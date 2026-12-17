import { prisma } from "./prisma";
import { makeId, withDb } from "./store";
import { isReportOpen, MAX_OWNED_PHONES, normalizeUzPhone, type StoredOwnedPhone, toStoredOwnedPhone } from "./owner";
import { issueOtp, verifyOtp } from "./otp";
import { ledgerMoveDemo, ledgerMoveTx, recordPrice, walletOwner, WALLET_SPENT } from "./wallet";

/**
 * Second-hand sale of a saved phone: the buyer asks, the current owner gets an SMS code and tells it to the
 * buyer, and the buyer's confirmation moves the OwnedPhone row to them (paid from the buyer's wallet while
 * WALLET_CHARGING=on: the role's record price, 5000 so'm for a person, 2000 for a store).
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
  | { phoneId: string; fromUserId: string; price: number };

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
  // The new owner starts clean: the old owner's label, holder and backup numbers do not travel with the phone.
  const reset = { userId: buyer.userId, label: null, holderName: null, holderPhone: null, backupPhone: null, reportRecordId: null };
  try {
    const { data } = await withDb<ConfirmResult>(
      async () =>
        prisma.$transaction(async (tx) => {
          const moved = await tx.ownedPhone.updateMany({ where: { id: phone.id, userId: ownerId }, data: reset });
          if (moved.count !== 1) return { error: "NOT_OWNED" as const };
          if (price > 0) await ledgerMoveTx(tx, { userId: buyer.userId, amount: -price, kind: "CHARGE", note, createdBy: null });
          const { id: _id, createdAt: _at, ...row } = record;
          await tx.phoneTransfer.create({ data: row });
          return { phoneId: phone.id, fromUserId: ownerId, price };
        }),
      (db) => {
        const row = (db.ownedPhones ?? []).find((p) => p.id === phone.id && p.userId === ownerId);
        if (!row) return { result: { error: "NOT_OWNED" } };
        if (price > 0) ledgerMoveDemo(db, { userId: buyer.userId, amount: -price, kind: "CHARGE", note, createdBy: null });
        Object.assign(row, reset);
        db.phoneTransfers = [...(db.phoneTransfers ?? []), record];
        return { result: { phoneId: phone.id, fromUserId: ownerId, price }, dirty: true };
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
