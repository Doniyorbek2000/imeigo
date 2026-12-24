import type { Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { prisma } from "./prisma";
import { createImeiReport, makeId, withDb, type StoredImeiRecord } from "./store";
import { decodeTac } from "./tac-db";
import { announceNewReport } from "./telegram/events";
import { chargeForRecord, refundCharge } from "./wallet";
import type { ReportStatus } from "./community-report";

/** One account may save this many phones: a family, not a shop. */
export const MAX_OWNED_PHONES = 10;
export const OWNER_LABEL_MAX = 40;

export interface StoredOwnedPhone {
  id: string;
  userId: string;
  imei: string;
  imei2: string | null;
  serialNumber: string | null;
  label: string | null;
  brand: string | null;
  model: string | null;
  reportRecordId: string | null;
  /** Set when the account holder registered someone else's phone. */
  holderName?: string | null;
  holderPhone?: string | null;
  /** The other SIM's number, 998XXXXXXXXX. */
  backupPhone?: string | null;
  createdAt: string;
}

export const HOLDER_NAME_MAX = 80;

/** What the owner sees about their open report, if any. */
export type OwnedReportState = "NONE" | "PENDING" | "PUBLISHED" | "REJECTED";

export interface OwnedPhoneView extends StoredOwnedPhone {
  reportState: OwnedReportState;
  reportStatus: ReportStatus | null;
  /** Names of earlier owners (oldest first) from transfers; shown only to the current owner, never their numbers. */
  previousOwners: string[];
}

/** Uzbek mobile number as 12 digits (998XXXXXXXXX), or null. Accepts "+998 90 123-45-67" and "901234567". */
export function normalizeUzPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  const full = digits.length === 9 ? `998${digits}` : digits;
  return /^998\d{9}$/.test(full) ? full : null;
}

/**
 * Owner accounts sign in by phone, but User.email is the unique login key. Owners get a
 * reserved, never-mailed key in that column instead of a second unique field.
 * The number is proven by an SMS code at registration and password reset (src/lib/otp.ts).
 */
export function ownerLoginKey(phone12: string): string {
  return `tel:${phone12}`;
}

/** A store's sign-in key (User.email): stores register by phone since 2026-12-15, apart from the owner's "tel:" key. */
export function storeLoginKey(phone12: string): string {
  return `shop:${phone12}`;
}

export function toStoredOwnedPhone(row: {
  id: string;
  userId: string;
  imei: string;
  imei2: string | null;
  serialNumber: string | null;
  label: string | null;
  brand: string | null;
  model: string | null;
  reportRecordId: string | null;
  holderName: string | null;
  holderPhone: string | null;
  backupPhone: string | null;
  createdAt: Date;
}): StoredOwnedPhone {
  return { ...row, createdAt: row.createdAt.toISOString() };
}

export function reportStateOf(record: Pick<StoredImeiRecord, "moderationStatus"> | null | undefined): OwnedReportState {
  if (!record) return "NONE";
  if (record.moderationStatus === "APPROVED") return "PUBLISHED";
  return record.moderationStatus === "REJECTED" ? "REJECTED" : "PENDING";
}

const EMAIL_MAX = 254;

/** Lowercased email, or null when it does not look like one. */
export function normalizeEmail(raw: string): string | null {
  const email = raw.trim().toLowerCase();
  return email.length <= EMAIL_MAX && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? email : null;
}

/** True when the email already logs in to some account: a store/admin login or another owner's second login. */
export async function isEmailTaken(email: string, exceptUserId: string | null = null): Promise<boolean> {
  const { data } = await withDb<boolean>(
    async () =>
      (await prisma.user.count({
        where: { OR: [{ email }, { ownerEmail: email }], ...(exceptUserId ? { NOT: { id: exceptUserId } } : {}) },
      })) > 0,
    (db) => ({
      result: db.users.some((u) => u.id !== exceptUserId && (u.email.toLowerCase() === email || u.ownerEmail === email)),
    })
  );
  return data;
}

/** The "tel:…" login key of the owner whose second login is this email, or null. */
export async function ownerKeyByEmail(email: string): Promise<string | null> {
  const { data } = await withDb<string | null>(
    async () => (await prisma.user.findFirst({ where: { ownerEmail: email }, select: { email: true } }))?.email ?? null,
    (db) => ({ result: db.users.find((u) => u.ownerEmail === email)?.email ?? null })
  );
  return data;
}

export interface OwnerAccount {
  phone: string | null;
  email: string | null;
  /** Only phone-owner accounts ("tel:…" login) get a second email login; stores and admins already log in by email. */
  isOwner: boolean;
  /** Owners and stores can delete themselves in the app; an admin account cannot. */
  canDelete: boolean;
}

export async function getOwnerAccount(userId: string): Promise<OwnerAccount | null> {
  const { data } = await withDb<OwnerAccount | null>(
    async () => {
      const u = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, phone: true, ownerEmail: true, role: true } });
      return u ? { phone: u.phone, email: u.ownerEmail, isOwner: u.email.startsWith("tel:"), canDelete: u.role !== "ADMIN" } : null;
    },
    (db) => {
      const u = db.users.find((x) => x.id === userId);
      return { result: u ? { phone: u.phone, email: u.ownerEmail ?? null, isOwner: u.email.startsWith("tel:"), canDelete: u.role !== "ADMIN" } : null };
    }
  );
  return data;
}

/** Sets (or with null, removes) an owner's second login email. */
export async function setOwnerEmail(userId: string, email: string | null): Promise<"OK" | "EMAIL_EXISTS" | "NOT_OWNER"> {
  const account = await getOwnerAccount(userId);
  if (!account?.isOwner) return "NOT_OWNER";
  if (email && (await isEmailTaken(email, userId))) return "EMAIL_EXISTS";
  await withDb<boolean>(
    async () => {
      await prisma.user.update({ where: { id: userId }, data: { ownerEmail: email } });
      return true;
    },
    (db) => {
      const idx = db.users.findIndex((u) => u.id === userId);
      if (idx < 0) return { result: false };
      db.users[idx] = { ...db.users[idx], ownerEmail: email };
      return { result: true, dirty: true };
    }
  );
  return "OK";
}

export async function registerOwnerAccount(input: { phone12: string; name: string; password: string; email?: string | null }) {
  const email = ownerLoginKey(input.phone12);
  const ownerEmail = input.email ?? null;
  const phone = `+${input.phone12}`;
  const passwordHash = await bcrypt.hash(input.password, 10);
  return withDb(
    async () => {
      if (await prisma.user.findUnique({ where: { email } })) return { error: "PHONE_EXISTS" as const };
      if (ownerEmail && (await prisma.user.count({ where: { OR: [{ email: ownerEmail }, { ownerEmail }] } })) > 0) {
        return { error: "EMAIL_EXISTS" as const };
      }
      const user = await prisma.user.create({
        data: { email, name: input.name, phone, ownerEmail, passwordHash, role: "USER" },
      });
      return { user: { id: user.id, email: user.email, name: user.name, phone: user.phone, role: "USER" as const } };
    },
    (db) => {
      if (db.users.some((u) => u.email === email)) return { result: { error: "PHONE_EXISTS" as const } };
      if (ownerEmail && db.users.some((u) => u.email.toLowerCase() === ownerEmail || u.ownerEmail === ownerEmail)) {
        return { result: { error: "EMAIL_EXISTS" as const } };
      }
      const user = {
        id: makeId("user"),
        email,
        name: input.name,
        phone,
        ownerEmail,
        passwordHash,
        role: "USER" as const,
        createdAt: new Date().toISOString(),
      };
      db.users.push(user);
      return {
        result: { user: { id: user.id, email, name: user.name, phone, role: "USER" as const } },
        dirty: true,
      };
    }
  );
}

export async function ownerExists(phone12: string): Promise<boolean> {
  const email = ownerLoginKey(phone12);
  const { data } = await withDb<boolean>(
    async () => (await prisma.user.count({ where: { email } })) > 0,
    (db) => ({ result: db.users.some((u) => u.email === email) })
  );
  return data;
}

/** Sets a new password for the owner account on this number (after SMS proof). Null when there is none. */
export async function resetOwnerPassword(phone12: string, password: string) {
  const email = ownerLoginKey(phone12);
  const passwordHash = await bcrypt.hash(password, 10);
  const { data } = await withDb<{ id: string; email: string; name: string } | null>(
    async () => {
      const user = await prisma.user.findUnique({ where: { email } });
      if (!user) return null;
      await prisma.user.update({ where: { id: user.id }, data: { passwordHash } });
      return { id: user.id, email: user.email, name: user.name };
    },
    (db) => {
      const idx = db.users.findIndex((u) => u.email === email);
      if (idx < 0) return { result: null };
      db.users[idx] = { ...db.users[idx], passwordHash };
      const u = db.users[idx];
      return { result: { id: u.id, email: u.email, name: u.name }, dirty: true };
    }
  );
  return data;
}

/**
 * Deletes an owner or store account after re-checking its password (App Store / Play Store require in-app deletion).
 * Saved phones, the store profile and SMS codes go with it; published records stay public with the author and store
 * unlinked (SET NULL), because buyers still rely on them. An admin account is refused.
 */
export async function deleteOwnerAccount(userId: string, password: string): Promise<"DELETED" | "WRONG_PASSWORD" | "NOT_ALLOWED"> {
  const { data } = await withDb<"DELETED" | "WRONG_PASSWORD" | "NOT_ALLOWED">(
    async () => {
      const user = await prisma.user.findUnique({ where: { id: userId } });
      if (!user || user.role === "ADMIN") return "NOT_ALLOWED";
      if (!(await bcrypt.compare(password, user.passwordHash))) return "WRONG_PASSWORD";
      const phone12 = normalizeUzPhone(user.phone ?? "");
      await prisma.$transaction([
        ...(phone12 ? [prisma.phoneOtp.deleteMany({ where: { phone: phone12 } })] : []),
        prisma.user.delete({ where: { id: userId } }),
      ]);
      return "DELETED";
    },
    (db) => {
      const user = db.users.find((u) => u.id === userId);
      if (!user || user.role === "ADMIN") return { result: "NOT_ALLOWED" };
      if (!bcrypt.compareSync(password, user.passwordHash)) return { result: "WRONG_PASSWORD" };
      db.users = db.users.filter((u) => u.id !== userId);
      db.ownedPhones = (db.ownedPhones ?? []).filter((p) => p.userId !== userId);
      db.otps = (db.otps ?? []).filter((o) => o.phone !== normalizeUzPhone(user.phone ?? ""));
      const storeId = db.partnerStores.find((s) => s.userId === userId)?.id;
      db.partnerStores = db.partnerStores.filter((s) => s.userId !== userId);
      db.imeiRecords = db.imeiRecords.map((r) => ({
        ...r,
        submittedById: r.submittedById === userId ? null : r.submittedById,
        partnerStoreId: storeId && r.partnerStoreId === storeId ? null : r.partnerStoreId,
      }));
      return { result: "DELETED", dirty: true };
    }
  );
  return data;
}

/** Contact number on the user row (owners, partners and admins all have one), for the admin reviewing a report. */
export async function getUserPhone(userId: string): Promise<string | null> {
  const { data } = await withDb(
    async () => (await prisma.user.findUnique({ where: { id: userId }, select: { phone: true } }))?.phone ?? null,
    (db) => ({ result: db.users.find((u) => u.id === userId)?.phone ?? null })
  );
  return data;
}

/** True when an owner registered this IMEI (as IMEI1 or IMEI2) in the app. */
export async function isImeiOwnerRegistered(imei: string): Promise<boolean> {
  const { data } = await withDb(
    async () => (await prisma.ownedPhone.count({ where: { OR: [{ imei }, { imei2: imei }] } })) > 0,
    (db) => ({ result: (db.ownedPhones ?? []).some((p) => p.imei === imei || p.imei2 === imei) })
  );
  return data;
}

/** The owner's phones with the moderation state of any open report, newest first. */
export async function listOwnedPhones(userId: string) {
  return withDb<OwnedPhoneView[]>(
    async () => {
      const rows = await prisma.ownedPhone.findMany({ where: { userId }, orderBy: { createdAt: "desc" } });
      const ids = rows.map((r) => r.reportRecordId).filter((id): id is string => Boolean(id));
      const [records, transfers] = await Promise.all([
        prisma.imeiRecord.findMany({
          where: { id: { in: ids } },
          select: { id: true, moderationStatus: true, status: true },
        }),
        prisma.phoneTransfer.findMany({
          where: { phoneId: { in: rows.map((r) => r.id) } },
          orderBy: { createdAt: "asc" },
          select: { phoneId: true, fromName: true },
        }),
      ]);
      const byId = new Map(records.map((r) => [r.id, r]));
      return rows.map((r) => {
        const rec = r.reportRecordId ? byId.get(r.reportRecordId) : undefined;
        return {
          ...toStoredOwnedPhone(r),
          reportState: reportStateOf(rec),
          reportStatus: rec ? (rec.status as ReportStatus) : null,
          previousOwners: transfers.filter((t) => t.phoneId === r.id).map((t) => t.fromName),
        };
      });
    },
    (db) => {
      const transfers = [...(db.phoneTransfers ?? [])].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      const result = (db.ownedPhones ?? [])
        .filter((p) => p.userId === userId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((p) => {
          const rec = p.reportRecordId ? db.imeiRecords.find((r) => r.id === p.reportRecordId) : undefined;
          return {
            ...p,
            reportState: reportStateOf(rec),
            reportStatus: rec ? (rec.status as ReportStatus) : null,
            previousOwners: transfers.filter((t) => t.phoneId === p.id).map((t) => t.fromName),
          };
        });
      return { result };
    }
  );
}

/** Until the transaction ends, no other one may give these IMEIs an owner: two at once would both see "free". */
export async function lockImeis(tx: Prisma.TransactionClient, imeis: string[]): Promise<void> {
  for (const imei of [...imeis].sort()) await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${imei}))`;
}

export async function addOwnedPhone(input: {
  userId: string;
  imei: string;
  imei2: string | null;
  serialNumber: string | null;
  label: string | null;
  holderName?: string | null;
  holderPhone?: string | null;
  backupPhone?: string | null;
}) {
  const tac = decodeTac(input.imei);
  const brand = tac.brand;
  const model = tac.recognized ? tac.model : null;
  // Either IMEI of a saved phone counts as a duplicate, whichever slot it was saved in.
  const clashes = (p: Pick<StoredOwnedPhone, "imei" | "imei2">) =>
    [p.imei, p.imei2].some((v) => v && (v === input.imei || v === input.imei2));
  // One owner per IMEI: a phone someone else saved moves only through a transfer (src/lib/transfer.ts).
  type AddResult = { error: "LIMIT" | "DUPLICATE" | "OWNED_BY_OTHER" } | { phone: StoredOwnedPhone };
  const imeis = [input.imei, ...(input.imei2 ? [input.imei2] : [])];

  return withDb<AddResult>(
    async () =>
      prisma.$transaction(async (tx) => {
        await lockImeis(tx, imeis);
        const mine = await tx.ownedPhone.findMany({ where: { userId: input.userId }, select: { imei: true, imei2: true } });
        if (mine.some(clashes)) return { error: "DUPLICATE" as const };
        const other = await tx.ownedPhone.count({
          where: { userId: { not: input.userId }, OR: [{ imei: { in: imeis } }, { imei2: { in: imeis } }] },
        });
        if (other > 0) return { error: "OWNED_BY_OTHER" as const };
        if (mine.length >= MAX_OWNED_PHONES) return { error: "LIMIT" as const };
        const row = await tx.ownedPhone.create({ data: { ...input, brand, model } });
        return { phone: toStoredOwnedPhone(row) };
      }),
    (db) => {
      const mine = (db.ownedPhones ?? []).filter((p) => p.userId === input.userId);
      if (mine.some(clashes)) return { result: { error: "DUPLICATE" } };
      if ((db.ownedPhones ?? []).some((p) => p.userId !== input.userId && clashes(p))) return { result: { error: "OWNED_BY_OTHER" } };
      if (mine.length >= MAX_OWNED_PHONES) return { result: { error: "LIMIT" } };
      const phone: StoredOwnedPhone = {
        id: makeId("own"),
        ...input,
        brand,
        model,
        reportRecordId: null,
        createdAt: new Date().toISOString(),
      };
      db.ownedPhones = [phone, ...(db.ownedPhones ?? [])];
      return { result: { phone }, dirty: true };
    }
  );
}

/** The phone, only if it belongs to this user. */
export async function findOwnedPhone(userId: string, phoneId: string) {
  return withDb<StoredOwnedPhone | null>(
    async () => {
      const row = await prisma.ownedPhone.findFirst({ where: { id: phoneId, userId } });
      return row ? toStoredOwnedPhone(row) : null;
    },
    (db) => ({ result: (db.ownedPhones ?? []).find((p) => p.id === phoneId && p.userId === userId) ?? null })
  );
}

/** Removes a saved phone. Refused while a report is open, so deleting cannot silently drop a theft report. */
export async function deleteOwnedPhone(userId: string, phoneId: string): Promise<"DELETED" | "NOT_FOUND" | "REPORT_OPEN"> {
  const { data: phone } = await findOwnedPhone(userId, phoneId);
  if (!phone) return "NOT_FOUND";
  if (await isReportOpen(phone.reportRecordId)) return "REPORT_OPEN";
  await withDb(
    async () => {
      await prisma.ownedPhone.deleteMany({ where: { id: phone.id, userId } });
      return true;
    },
    (db) => {
      db.ownedPhones = (db.ownedPhones ?? []).filter((p) => p.id !== phone.id);
      return { result: true, dirty: true };
    }
  );
  return "DELETED";
}

export type PaidDeleteResult = "DELETED" | "NOT_FOUND" | "REPORT_OPEN" | { error: "INSUFFICIENT_FUNDS"; price: number; balance: number };

/**
 * Removing a phone is paid like adding it (user's pricing, 2026-12-24: 2000 so'm for everyone). The charge is
 * taken first and given back when nothing was removed, so a refused removal costs nothing.
 */
export async function deleteOwnedPhonePaid(userId: string, role: "USER" | "PARTNER" | "ADMIN", phoneId: string): Promise<PaidDeleteResult> {
  const { data: phone } = await findOwnedPhone(userId, phoneId);
  if (!phone) return "NOT_FOUND";
  // No IMEI in the wallet history for someone else's phone, as when it was added.
  const noteName = phone.holderName ? "boshqa shaxs telefoni" : phone.imei;
  const charge = await chargeForRecord(userId, role, `O'chirish: ${noteName}`);
  if ("error" in charge) return charge;
  const refund = () => refundCharge(userId, charge.charged, `Qaytarildi: ${noteName}`);
  let result: Awaited<ReturnType<typeof deleteOwnedPhone>>;
  try {
    result = await deleteOwnedPhone(userId, phoneId);
  } catch (err) {
    await refund();
    throw err;
  }
  if (result !== "DELETED") await refund();
  return result;
}

/** A linked report blocks a new one only while pending or published; an admin-rejected one is closed. */
export async function isReportOpen(recordId: string | null): Promise<boolean> {
  if (!recordId) return false;
  const { data } = await withDb(
    async () => (await prisma.imeiRecord.findUnique({ where: { id: recordId }, select: { moderationStatus: true } }))?.moderationStatus ?? null,
    (db) => ({ result: db.imeiRecords.find((r) => r.id === recordId)?.moderationStatus ?? null })
  );
  return data === "PENDING" || data === "APPROVED";
}

export async function linkReport(phoneId: string, reportRecordId: string | null) {
  return withDb(
    async () => {
      await prisma.ownedPhone.update({ where: { id: phoneId }, data: { reportRecordId } });
      return true;
    },
    (db) => {
      const idx = (db.ownedPhones ?? []).findIndex((p) => p.id === phoneId);
      if (idx < 0 || !db.ownedPhones) return { result: false };
      db.ownedPhones[idx] = { ...db.ownedPhones[idx], reportRecordId };
      return { result: true, dirty: true };
    }
  );
}

/**
 * Files the same pending STOLEN/LOST record /report creates (admin approves before buyers see it),
 * with IMEI2 and serial attached so the phone is found by any of them.
 */
export async function reportOwnedPhone(input: {
  phone: StoredOwnedPhone;
  ownerPhone: string | null;
  userId: string;
  status: ReportStatus;
  description: string;
  caseNumber: string | null;
}): Promise<"REPORTED" | "ALREADY_REPORTED"> {
  if (await isReportOpen(input.phone.reportRecordId)) return "ALREADY_REPORTED";
  const tac = decodeTac(input.phone.imei);
  const { data: record } = await createImeiReport({
    imei: input.phone.imei,
    imei2: input.phone.imei2,
    serialNumber: input.phone.serialNumber,
    tac: tac.tac,
    brand: input.phone.brand ?? tac.brand,
    model: input.phone.model ?? tac.model,
    status: input.status,
    moderationStatus: "PENDING",
    sourceType: "COMMUNITY",
    storeName: null,
    contactInfo: input.ownerPhone,
    description: input.description,
    proofUrl: null,
    contractNumber: input.caseNumber,
    submittedById: input.userId,
  });
  await linkReport(input.phone.id, record.id);
  await announceNewReport(record);
  return "REPORTED";
}

/**
 * Owner got the phone back: hide the report from buyers (kept for the audit trail) and unlink it.
 * Only the account's own report closes: anyone can save any IMEI, so an admin-set flag stays until an admin clears it.
 */
export async function markOwnedPhoneFound(phone: StoredOwnedPhone): Promise<boolean> {
  const recordId = phone.reportRecordId;
  if (!recordId) return false;
  const { data: closed } = await withDb<boolean>(
    async () =>
      (
        await prisma.imeiRecord.updateMany({
          where: { id: recordId, submittedById: phone.userId },
          data: { moderationStatus: "REJECTED" },
        })
      ).count === 1,
    (db) => {
      const idx = db.imeiRecords.findIndex((r) => r.id === recordId && r.submittedById === phone.userId);
      if (idx < 0) return { result: false };
      db.imeiRecords[idx] = { ...db.imeiRecords[idx], moderationStatus: "REJECTED" };
      return { result: true, dirty: true };
    }
  );
  if (!closed) return false;
  await linkReport(phone.id, null);
  return true;
}

/** Sets or clears the second SIM number of one of the user's phones (998XXXXXXXXX or null). */
export async function setOwnedPhoneBackup(userId: string, phoneId: string, backupPhone: string | null): Promise<boolean> {
  const { data } = await withDb<boolean>(
    async () => (await prisma.ownedPhone.updateMany({ where: { id: phoneId, userId }, data: { backupPhone } })).count === 1,
    (db) => {
      const idx = (db.ownedPhones ?? []).findIndex((p) => p.id === phoneId && p.userId === userId);
      if (idx < 0 || !db.ownedPhones) return { result: false };
      db.ownedPhones[idx] = { ...db.ownedPhones[idx], backupPhone };
      return { result: true, dirty: true };
    }
  );
  return data;
}
