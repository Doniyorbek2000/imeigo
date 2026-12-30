import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { prisma } from "./prisma";
import { makeId, withDb } from "./store";
import { decodeTac } from "./tac-db";
import { maskName, maskPhone } from "./mask";
import { isReportOpen, lockImeis, MAX_OWNED_PHONES, normalizeUzPhone, ownerLoginKey, type StoredOwnedPhone, toStoredOwnedPhone } from "./owner";
import { issueOtp, verifyOtp } from "./otp";
import { ledgerMoveDemo, ledgerMoveTx, recordPrice, walletOwner, WALLET_SPENT } from "./wallet";

/**
 * Second-hand sale of a saved phone: the buyer asks, the current owner gets an SMS code and tells it to the
 * buyer, and the buyer's confirmation moves the OwnedPhone row to them (paid from the buyer's wallet while
 * WALLET_CHARGING=on: the role's record price, 2000 so'm).
 * The old owner's name stays in PhoneTransfer as history, shown only to the current owner; their number never is.
 */

export interface StoredPhoneTransfer {
  id: string;
  phoneId: string;
  imei: string;
  fromUserId: string;
  fromName: string;
  toUserId: string;
  price: number;
  createdAt: string;
}

type Role = "USER" | "PARTNER" | "ADMIN";

interface CurrentOwner {
  phone: StoredOwnedPhone;
  ownerId: string;
  ownerName: string;
  ownerPhone12: string | null;
}

type Refusal = "NOT_OWNED" | "ALREADY_YOURS" | "REPORT_OPEN" | "LIMIT" | "OWNER_UNREACHABLE";

/** The new owner starts clean: the old owner's label, holder and backup numbers do not travel with the phone. */
const CLEARED = { label: null, holderName: null, holderPhone: null, backupPhone: null, reportRecordId: null };

/** The code is valid only for this phone going to this buyer. */
export const transferContext = (phoneId: string, buyerId: string) => `${phoneId}:${buyerId}`;

const hasImei = (p: Pick<StoredOwnedPhone, "imei" | "imei2">, imei: string) => p.imei === imei || p.imei2 === imei;

/** The account's SMS number: its phone field, else the number inside an owner ("tel:") or store ("shop:") login key. */
function accountNumber(user: { phone: string | null; email: string }): string | null {
  return normalizeUzPhone(user.phone ?? "") ?? user.email.match(/^(?:tel|shop):(998\d{9})$/)?.[1] ?? null;
}

/** Who holds the IMEI now (the earliest saved row, if old duplicates exist) and whether the buyer can take it. */
async function lookup(imei: string, buyerId: string): Promise<{ owner: CurrentOwner; buyerCount: number } | { error: Refusal }> {
  const { data } = await withDb(
    async () => {
      const rows = await prisma.ownedPhone.findMany({
        where: { OR: [{ imei }, { imei2: imei }, { userId: buyerId }] },
        orderBy: { createdAt: "asc" },
        include: { user: { select: { name: true, phone: true, email: true } } },
      });
      return rows.map((r) => ({ phone: toStoredOwnedPhone(r), user: r.user }));
    },
    (db) => ({
      result: (db.ownedPhones ?? [])
        .filter((p) => hasImei(p, imei) || p.userId === buyerId)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        .map((p) => {
          const u = db.users.find((x) => x.id === p.userId);
          return { phone: p, user: { name: u?.name ?? "", phone: u?.phone ?? null, email: u?.email ?? "" } };
        }),
    })
  );
  const buyers = data.filter((r) => r.phone.userId === buyerId);
  if (buyers.some((r) => hasImei(r.phone, imei))) return { error: "ALREADY_YOURS" };
  const held = data.find((r) => r.phone.userId !== buyerId && hasImei(r.phone, imei));
  if (!held) return { error: "NOT_OWNED" };
  if (await isReportOpen(held.phone.reportRecordId)) return { error: "REPORT_OPEN" };
  if (buyers.length >= MAX_OWNED_PHONES) return { error: "LIMIT" };
  const ownerPhone12 = accountNumber(held.user);
  if (!ownerPhone12) return { error: "OWNER_UNREACHABLE" };
  return {
    owner: { phone: held.phone, ownerId: held.phone.userId, ownerName: held.user.name, ownerPhone12 },
    buyerCount: buyers.length,
  };
}

export type StartResult =
  | { error: Refusal | "CODE_COOLDOWN" | "CODE_LIMIT" }
  | { code: string; ownerPhone12: string; ownerId: string; imei: string };

/** Issues the SMS code for the current owner; the caller sends it. */
export async function startTransfer(buyerId: string, imei: string, now = Date.now()): Promise<StartResult> {
  const found = await lookup(imei, buyerId);
  if ("error" in found) return found;
  const { phone, ownerId, ownerPhone12 } = found.owner;
  const issued = await issueOtp(ownerPhone12!, "TRANSFER", now, transferContext(phone.id, buyerId));
  if ("error" in issued) return issued;
  return { code: issued.code, ownerPhone12: ownerPhone12!, ownerId, imei: phone.imei };
}

export type ConfirmResult =
  | { error: Refusal | "INVALID_CODE" }
  | { error: "INSUFFICIENT_FUNDS"; price: number; balance: number }
  /** heldName: set when the old owner had registered it for someone else, so their notice must not carry the IMEI. */
  | { phoneId: string; fromUserId: string; price: number; heldName: string | null };

/** Checks the old owner's code and moves the phone to the buyer, charging the buyer in the same transaction. */
export async function confirmTransfer(buyer: { userId: string; role: Role }, imei: string, code: string, now = Date.now()): Promise<ConfirmResult> {
  const found = await lookup(imei, buyer.userId);
  if ("error" in found) return found;
  const { phone, ownerId, ownerName, ownerPhone12 } = found.owner;

  // Funds first: a buyer who cannot pay should not burn the owner's one-time code.
  const price = recordPrice(buyer.role);
  if (price > 0) {
    const balance = (await walletOwner(buyer.userId))?.balance ?? 0;
    if (balance < price) return { error: "INSUFFICIENT_FUNDS", price, balance };
  }
  if (!(await verifyOtp(ownerPhone12!, "TRANSFER", code, now, transferContext(phone.id, buyer.userId)))) {
    return { error: "INVALID_CODE" };
  }

  const record: StoredPhoneTransfer = {
    id: makeId("ptr"),
    phoneId: phone.id,
    imei: phone.imei,
    fromUserId: ownerId,
    fromName: ownerName,
    toUserId: buyer.userId,
    price,
    createdAt: new Date(now).toISOString(),
  };
  const note = `Telefon o'tkazildi: ${phone.imei}`;
  const heldName = phone.holderName ? phone.label || maskName(phone.holderName) : null;
  const reset = { userId: buyer.userId, ...CLEARED };
  try {
    const { data } = await withDb<ConfirmResult>(
      async () =>
        prisma.$transaction(async (tx) => {
          const moved = await tx.ownedPhone.updateMany({ where: { id: phone.id, userId: ownerId }, data: reset });
          if (moved.count !== 1) return { error: "NOT_OWNED" as const };
          if (price > 0) await ledgerMoveTx(tx, { userId: buyer.userId, amount: -price, kind: "CHARGE", note, createdBy: null });
          const { id: _id, createdAt: _at, ...row } = record;
          await tx.phoneTransfer.create({ data: row });
          return { phoneId: phone.id, fromUserId: ownerId, price, heldName };
        }),
      (db) => {
        const row = (db.ownedPhones ?? []).find((p) => p.id === phone.id && p.userId === ownerId);
        if (!row) return { result: { error: "NOT_OWNED" } };
        if (price > 0) ledgerMoveDemo(db, { userId: buyer.userId, amount: -price, kind: "CHARGE", note, createdBy: null });
        Object.assign(row, reset);
        db.phoneTransfers = [...(db.phoneTransfers ?? []), record];
        return { result: { phoneId: phone.id, fromUserId: ownerId, price, heldName }, dirty: true };
      }
    );
    return data;
  } catch (err) {
    if (err instanceof Error && err.message === WALLET_SPENT) {
      return { error: "INSUFFICIENT_FUNDS", price, balance: (await walletOwner(buyer.userId))?.balance ?? 0 };
    }
    throw err;
  }
}

/*
 * Handover: the seller (usually a store) registers a phone to a customer by the customer's number and name.
 * The customer gets the SMS code and tells it to the seller; the phone lands in the customer's account, which is
 * made for them if they have none (they sign in on that number with the SMS "forgot password" step). The seller
 * pays the role price and afterwards sees the customer only masked, and never the IMEI.
 */

export const HANDOVER_NAME_MAX = 80;

const handoverContext = (imei: string, senderId: string) => `hand:${imei}:${senderId}`;

type HandoverRefusal = "OWNED_BY_OTHER" | "REPORT_OPEN" | "ALREADY_THEIRS" | "SELF" | "LIMIT";

interface HandoverPlan {
  /** The sender's own saved row, which moves; null when the customer gets a new row. */
  held: StoredOwnedPhone | null;
  /** The customer's account on that number; null when one has to be made. */
  recipientId: string | null;
}

async function planHandover(senderId: string, imei: string, phone12: string): Promise<HandoverPlan | { error: HandoverRefusal }> {
  const key = ownerLoginKey(phone12);
  const { data } = await withDb(
    async () => {
      const recipient = await prisma.user.findUnique({ where: { email: key }, select: { id: true } });
      const rows = await prisma.ownedPhone.findMany({
        where: { OR: [{ imei }, { imei2: imei }, ...(recipient ? [{ userId: recipient.id }] : [])] },
        orderBy: { createdAt: "asc" },
      });
      return { recipientId: recipient?.id ?? null, rows: rows.map(toStoredOwnedPhone) };
    },
    (db) => {
      const recipientId = db.users.find((u) => u.email === key)?.id ?? null;
      const rows = (db.ownedPhones ?? [])
        .filter((p) => hasImei(p, imei) || p.userId === recipientId)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      return { result: { recipientId, rows } };
    }
  );
  const { recipientId, rows } = data;
  if (recipientId === senderId) return { error: "SELF" };
  const holders = rows.filter((r) => hasImei(r, imei));
  if (recipientId && holders.some((r) => r.userId === recipientId)) return { error: "ALREADY_THEIRS" };
  // Old duplicates belong to the earliest saver, as in lookup().
  const held = holders[0] ?? null;
  if (held && held.userId !== senderId) return { error: "OWNED_BY_OTHER" };
  if (held && (await isReportOpen(held.reportRecordId))) return { error: "REPORT_OPEN" };
  if (recipientId && rows.filter((r) => r.userId === recipientId).length >= MAX_OWNED_PHONES) return { error: "LIMIT" };
  return { held, recipientId };
}

/** Issues the SMS code for the customer's number; the caller sends it. */
export async function startHandover(senderId: string, imei: string, phone12: string, now = Date.now()) {
  const plan = await planHandover(senderId, imei, phone12);
  if ("error" in plan) return plan;
  return issueOtp(phone12, "TRANSFER", now, handoverContext(imei, senderId));
}

export type HandoverResult =
  | { error: HandoverRefusal | "INVALID_CODE" }
  | { error: "INSUFFICIENT_FUNDS"; price: number; balance: number }
  | { phoneId: string; recipientId: string; isNewAccount: boolean; price: number };

const HANDOVER_RACE = "HANDOVER_RACE";

/** Checks the customer's code, puts the phone in their account (making the account if needed) and charges the seller. */
export async function confirmHandover(
  sender: { userId: string; role: Role; name: string },
  input: { imei: string; phone12: string; name: string },
  code: string,
  now = Date.now(),
  /** Set for a sale from the store's stock, so its return can give the fee back (src/lib/stock-fee.ts). */
  ref: string | null = null
): Promise<HandoverResult> {
  const plan = await planHandover(sender.userId, input.imei, input.phone12);
  if ("error" in plan) return plan;
  const price = recordPrice(sender.role);
  if (price > 0) {
    const balance = (await walletOwner(sender.userId))?.balance ?? 0;
    if (balance < price) return { error: "INSUFFICIENT_FUNDS", price, balance };
  }
  if (!(await verifyOtp(input.phone12, "TRANSFER", code, now, handoverContext(input.imei, sender.userId)))) {
    return { error: "INVALID_CODE" };
  }

  // A made-up password nobody knows: the customer sets their own with the SMS "forgot password" step.
  const passwordHash = await bcrypt.hash(randomBytes(24).toString("hex"), 10);
  const newUser = { email: ownerLoginKey(input.phone12), name: input.name, phone: `+${input.phone12}`, passwordHash, role: "USER" as const };
  const tac = decodeTac(input.imei);
  const fresh = { imei: input.imei, imei2: null, serialNumber: null, label: null, brand: tac.brand, model: tac.recognized ? tac.model : null };
  // The seller's ledger line carries no IMEI: the seller keeps nothing of the sale but the money spent.
  const note = "Telefon mijozga rasmiylashtirildi";
  const isNewAccount = !plan.recipientId;

  try {
    const { data } = await withDb<HandoverResult>(
      async () =>
        prisma.$transaction(async (tx) => {
          const recipientId = (await tx.user.upsert({ where: { email: newUser.email }, create: newUser, update: {}, select: { id: true } })).id;
          let phoneId: string;
          if (plan.held) {
            const moved = await tx.ownedPhone.updateMany({ where: { id: plan.held.id, userId: sender.userId }, data: { userId: recipientId, ...CLEARED } });
            if (moved.count !== 1) throw new Error(HANDOVER_RACE);
            phoneId = plan.held.id;
          } else {
            // Someone may have saved the phone since the plan was made.
            await lockImeis(tx, [input.imei]);
            if ((await tx.ownedPhone.count({ where: { OR: [{ imei: input.imei }, { imei2: input.imei }] } })) > 0) throw new Error(HANDOVER_RACE);
            phoneId = (await tx.ownedPhone.create({ data: { userId: recipientId, ...fresh } })).id;
          }
          if (price > 0) await ledgerMoveTx(tx, { userId: sender.userId, amount: -price, kind: "CHARGE", note, createdBy: null, ref });
          await tx.phoneTransfer.create({
            data: { phoneId, imei: input.imei, fromUserId: sender.userId, fromName: sender.name, toUserId: recipientId, price },
          });
          return { phoneId, recipientId, isNewAccount, price };
        }),
      (db) => {
        const stillFree = plan.held
          ? (db.ownedPhones ?? []).some((p) => p.id === plan.held!.id && p.userId === sender.userId)
          : !(db.ownedPhones ?? []).some((p) => hasImei(p, input.imei));
        if (!stillFree) throw new Error(HANDOVER_RACE);
        let recipientId = db.users.find((u) => u.email === newUser.email)?.id;
        if (!recipientId) {
          recipientId = makeId("user");
          db.users.push({ id: recipientId, ...newUser, ownerEmail: null, createdAt: new Date(now).toISOString() });
        }
        if (price > 0) ledgerMoveDemo(db, { userId: sender.userId, amount: -price, kind: "CHARGE", note, createdBy: null, ref });
        const phoneId = plan.held?.id ?? makeId("own");
        db.ownedPhones = plan.held
          ? (db.ownedPhones ?? []).map((p) => (p.id === phoneId ? { ...p, userId: recipientId!, ...CLEARED } : p))
          : [{ id: phoneId, userId: recipientId, ...fresh, reportRecordId: null, createdAt: new Date(now).toISOString() }, ...(db.ownedPhones ?? [])];
        db.phoneTransfers = [
          ...(db.phoneTransfers ?? []),
          { id: makeId("ptr"), phoneId, imei: input.imei, fromUserId: sender.userId, fromName: sender.name, toUserId: recipientId, price, createdAt: new Date(now).toISOString() },
        ];
        return { result: { phoneId, recipientId, isNewAccount, price }, dirty: true };
      }
    );
    return data;
  } catch (err) {
    if (err instanceof Error && err.message === HANDOVER_RACE) return { error: "OWNED_BY_OTHER" };
    if (err instanceof Error && err.message === WALLET_SPENT) {
      return { error: "INSUFFICIENT_FUNDS", price, balance: (await walletOwner(sender.userId))?.balance ?? 0 };
    }
    throw err;
  }
}

/*
 * Release: a customer brings a phone back to the store that registered it to them. The customer's SMS code takes the
 * phone off their account, so the store can sell it again.
 */

const releaseContext = (phoneId: string, storeUserId: string) => `back:${phoneId}:${storeUserId}`;

/** The phone while it is still with the customer this seller registered it to; null when they no longer hold it. */
async function phoneStillWithCustomer(storeUserId: string, imei: string): Promise<{ phone: StoredOwnedPhone; phone12: string | null } | null> {
  const { data } = await withDb<{ phone: StoredOwnedPhone; phone12: string | null } | null>(
    async () => {
      const sale = await prisma.phoneTransfer.findFirst({ where: { imei, fromUserId: storeUserId }, orderBy: { createdAt: "desc" } });
      const row = sale && (await prisma.ownedPhone.findFirst({ where: { id: sale.phoneId, userId: sale.toUserId }, include: { user: true } }));
      if (!row) return null;
      const { user, ...phone } = row;
      return { phone: toStoredOwnedPhone(phone), phone12: accountNumber(user) };
    },
    (db) => {
      const sale = (db.phoneTransfers ?? [])
        .filter((t) => t.imei === imei && t.fromUserId === storeUserId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
      const phone = sale && (db.ownedPhones ?? []).find((p) => p.id === sale.phoneId && p.userId === sale.toUserId);
      const user = phone && db.users.find((u) => u.id === phone.userId);
      return { result: phone && user ? { phone, phone12: accountNumber(user) } : null };
    }
  );
  return data;
}

/** Issues the SMS code for the customer who brings the phone back; the caller sends it. */
export async function startRelease(
  storeUserId: string,
  imei: string,
  now = Date.now()
): Promise<{ code: string; phone12: string } | { error: "NOT_OWNED" | "REPORT_OPEN" | "OWNER_UNREACHABLE" | "CODE_COOLDOWN" | "CODE_LIMIT" }> {
  const held = await phoneStillWithCustomer(storeUserId, imei);
  if (!held) return { error: "NOT_OWNED" };
  if (await isReportOpen(held.phone.reportRecordId)) return { error: "REPORT_OPEN" };
  if (!held.phone12) return { error: "OWNER_UNREACHABLE" };
  const issued = await issueOtp(held.phone12, "TRANSFER", now, releaseContext(held.phone.id, storeUserId));
  return "error" in issued ? issued : { code: issued.code, phone12: held.phone12 };
}

/** "FREE": the phone is off the customer's account. "HELD": it is still there, because no code was given. */
export async function releasePhone(storeUserId: string, imei: string, code: string, now = Date.now()): Promise<"FREE" | "HELD" | { error: "INVALID_CODE" | "REPORT_OPEN" }> {
  const held = await phoneStillWithCustomer(storeUserId, imei);
  if (!held) return "FREE";
  if (!code) return "HELD";
  if (await isReportOpen(held.phone.reportRecordId)) return { error: "REPORT_OPEN" };
  if (!held.phone12 || !(await verifyOtp(held.phone12, "TRANSFER", code, now, releaseContext(held.phone.id, storeUserId)))) return { error: "INVALID_CODE" };
  const { id, userId } = held.phone;
  await withDb(
    async () => (await prisma.ownedPhone.deleteMany({ where: { id, userId } })).count,
    (db) => {
      db.ownedPhones = (db.ownedPhones ?? []).filter((p) => p.id !== id || p.userId !== userId);
      return { result: 1, dirty: true };
    }
  );
  return "FREE";
}

/** What the seller sees of a past sale: when, the price, and the customer masked. Never the IMEI or full contact. */
export interface HandoverView {
  id: string;
  createdAt: string;
  price: number;
  toName: string;
  toPhone: string;
}

export async function listHandovers(senderId: string, take = 50): Promise<HandoverView[]> {
  type Row = { id: string; createdAt: string; price: number; to?: { name: string; phone: string | null; email: string } };
  const { data } = await withDb<Row[]>(
    async () => {
      const rows = await prisma.phoneTransfer.findMany({ where: { fromUserId: senderId }, orderBy: { createdAt: "desc" }, take });
      const users = await prisma.user.findMany({
        where: { id: { in: [...new Set(rows.map((r) => r.toUserId))] } },
        select: { id: true, name: true, phone: true, email: true },
      });
      return rows.map((r) => ({ id: r.id, createdAt: r.createdAt.toISOString(), price: r.price, to: users.find((u) => u.id === r.toUserId) }));
    },
    (db) => ({
      result: (db.phoneTransfers ?? [])
        .filter((r) => r.fromUserId === senderId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, take)
        .map((r) => {
          const u = db.users.find((x) => x.id === r.toUserId);
          return { id: r.id, createdAt: r.createdAt, price: r.price, to: u && { name: u.name, phone: u.phone ?? null, email: u.email } };
        }),
    })
  );
  return data.map((r) => {
    const number = r.to ? accountNumber(r.to) : null;
    return { id: r.id, createdAt: r.createdAt, price: r.price, toName: maskName(r.to?.name ?? ""), toPhone: number ? maskPhone(number) : "" };
  });
}
