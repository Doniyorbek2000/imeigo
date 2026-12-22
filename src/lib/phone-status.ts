import { prisma } from "./prisma";
import { createImeiReport, withDb, type StoredImeiRecord } from "./store";
import { decodeTac } from "./tac-db";
import { hideHolderData } from "./holder-privacy";
import {
  isReportOpen,
  linkReport,
  markOwnedPhoneFound,
  reportStateOf,
  toStoredOwnedPhone,
  type OwnedPhoneView,
  type StoredOwnedPhone,
} from "./owner";
import type { ReportStatus } from "./community-report";

/**
 * Status changes backed by a proof: an SMS code to a number linked to the phone (owner, holder or the
 * other SIM), or an admin decision. Anyone can link any IMEI to their own number, so an SMS-proven
 * STOLEN/LOST goes to admin moderation first; only an admin decision is public at once.
 */

const MAX_PHONES_PER_NUMBER = 10;

/** Statuses an admin may set by IMEI; CLEAN closes every open record instead of adding one. */
export const ADMIN_STATUSES = ["STOLEN", "LOST", "INSTALLMENT", "MDM_LOCKED", "CLEAN"] as const;
export type AdminStatus = (typeof ADMIN_STATUSES)[number];

/** Saved phones the number is linked to: the account's own number, the holder's, or the backup SIM. */
export async function listPhonesByNumber(phone12: string): Promise<OwnedPhoneView[]> {
  const { data } = await withDb<OwnedPhoneView[]>(
    async () => {
      const rows = await prisma.ownedPhone.findMany({
        where: {
          OR: [{ backupPhone: phone12 }, { holderPhone: phone12 }, { user: { phone: { in: [`+${phone12}`, phone12] } } }],
        },
        orderBy: { createdAt: "desc" },
        take: MAX_PHONES_PER_NUMBER,
      });
      const ids = rows.map((r) => r.reportRecordId).filter((id): id is string => Boolean(id));
      const records = await prisma.imeiRecord.findMany({
        where: { id: { in: ids } },
        select: { id: true, moderationStatus: true, status: true },
      });
      const byId = new Map(records.map((r) => [r.id, r]));
      return rows.map((r) => {
        const rec = r.reportRecordId ? byId.get(r.reportRecordId) : undefined;
        // Ownership history is shown on the owner's own list only, never to whoever proves a linked number.
        return { ...toStoredOwnedPhone(r), reportState: reportStateOf(rec), reportStatus: rec ? (rec.status as ReportStatus) : null, previousOwners: [] };
      });
    },
    (db) => {
      const ownerIds = new Set(db.users.filter((u) => u.phone === `+${phone12}` || u.phone === phone12).map((u) => u.id));
      const result = (db.ownedPhones ?? [])
        .filter((p) => p.backupPhone === phone12 || p.holderPhone === phone12 || ownerIds.has(p.userId))
        .slice(0, MAX_PHONES_PER_NUMBER)
        .map((p) => {
          const rec = p.reportRecordId ? db.imeiRecords.find((r) => r.id === p.reportRecordId) : undefined;
          return { ...p, reportState: reportStateOf(rec), reportStatus: rec ? (rec.status as ReportStatus) : null, previousOwners: [] };
        });
      return { result };
    },
  );
  return data;
}

/** The phone as the person on this number may see it: the holder and the second SIM see it whole, the registrar does not. */
export function viewForNumber(phone: OwnedPhoneView, phone12: string): OwnedPhoneView {
  return phone.holderPhone === phone12 || phone.backupPhone === phone12 ? phone : hideHolderData(phone);
}

/**
 * Where the LOST code goes: only the phones' second SIM numbers, never the main one, because a stolen
 * phone usually still holds its main SIM and the thief would read the code. Empty when no phone has a
 * second SIM (saved before it was required): the owner then goes through the admin.
 */
export function lostCodeTargets(phones: { backupPhone?: string | null }[]): string[] {
  return [...new Set(phones.map((p) => p.backupPhone).filter((n): n is string => Boolean(n)))];
}

/**
 * Files an SMS-proven STOLEN/LOST for moderation, or re-labels the phone's open report (keeping its
 * moderation state). Returns the new pending record, or null when an open one was re-labelled.
 */
export async function publishVerifiedReport(input: {
  phone: StoredOwnedPhone;
  status: ReportStatus;
  contact: string;
  note: string;
  storeName?: string | null;
  partnerStoreId?: string | null;
}): Promise<StoredImeiRecord | null> {
  const recordId = input.phone.reportRecordId;
  if (recordId && (await isReportOpen(recordId))) {
    await withDb(
      async () => {
        // Own report only: a flag an admin set stays as the admin worded it.
        await prisma.imeiRecord.updateMany({
          where: { id: recordId, submittedById: input.phone.userId },
          data: { status: input.status, description: input.note },
        });
        return true;
      },
      (db) => {
        const idx = db.imeiRecords.findIndex((r) => r.id === recordId && r.submittedById === input.phone.userId);
        if (idx >= 0) db.imeiRecords[idx] = { ...db.imeiRecords[idx], status: input.status, description: input.note };
        return { result: true, dirty: true };
      },
    );
    return null;
  }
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
    storeName: input.storeName ?? null,
    contactInfo: input.contact,
    description: input.note,
    proofUrl: null,
    contractNumber: null,
    partnerStoreId: input.partnerStoreId ?? null,
    submittedById: input.phone.userId,
  });
  await linkReport(input.phone.id, record.id);
  return record;
}

/** The phone is back: same as the owner pressing "found". */
export async function closeVerifiedReport(phone: StoredOwnedPhone): Promise<boolean> {
  return markOwnedPhoneFound(phone);
}

/** Hides every open record for the IMEI (kept for the audit trail) and unlinks saved phones from them. */
async function closeOpenRecords(imei: string): Promise<number> {
  const { data } = await withDb<number>(
    async () => {
      const [closed] = await prisma.$transaction([
        prisma.imeiRecord.updateMany({
          where: { OR: [{ imei }, { imei2: imei }], moderationStatus: { in: ["PENDING", "APPROVED"] } },
          data: { moderationStatus: "REJECTED" },
        }),
        prisma.ownedPhone.updateMany({ where: { OR: [{ imei }, { imei2: imei }] }, data: { reportRecordId: null } }),
      ]);
      return closed.count;
    },
    (db) => {
      let count = 0;
      db.imeiRecords = db.imeiRecords.map((r) => {
        if ((r.imei !== imei && r.imei2 !== imei) || r.moderationStatus === "REJECTED") return r;
        count += 1;
        return { ...r, moderationStatus: "REJECTED" };
      });
      db.ownedPhones = (db.ownedPhones ?? []).map((p) => (p.imei === imei || p.imei2 === imei ? { ...p, reportRecordId: null } : p));
      return { result: count, dirty: true };
    },
  );
  return data;
}

/**
 * Admin override by IMEI: the new status replaces whatever was open, so a check shows exactly one answer.
 * Returns the user ids of accounts that saved this phone, to tell them.
 */
export async function adminSetImeiStatus(imei: string, status: AdminStatus, adminName: string): Promise<{ closed: number; ownerIds: string[] }> {
  const closed = await closeOpenRecords(imei);
  const { data: owned } = await withDb<StoredOwnedPhone[]>(
    async () => (await prisma.ownedPhone.findMany({ where: { OR: [{ imei }, { imei2: imei }] }, take: 10 })).map(toStoredOwnedPhone),
    (db) => ({ result: (db.ownedPhones ?? []).filter((p) => p.imei === imei || p.imei2 === imei).slice(0, 10) }),
  );
  const ownerIds = [...new Set(owned.map((p) => p.userId))];
  if (status === "CLEAN") return { closed, ownerIds };

  const tac = decodeTac(imei);
  const first = owned[0];
  const { data: record } = await createImeiReport({
    imei,
    // Entered by IMEI2: keep IMEI1 on the record too, so a check by either SIM slot finds it.
    imei2: first ? (first.imei === imei ? first.imei2 : first.imei) : null,
    serialNumber: first?.serialNumber ?? null,
    tac: tac.tac,
    brand: first?.brand ?? tac.brand,
    model: first?.model ?? tac.model,
    status,
    moderationStatus: "APPROVED",
    sourceType: "COMMUNITY",
    storeName: "IMEGO admin",
    contactInfo: null,
    description: `Admin tomonidan o'rnatildi (${adminName})`,
    proofUrl: null,
    contractNumber: null,
    submittedById: null,
  });
  // Linked so owners see the flag on their phone; only an admin clears it (markOwnedPhoneFound closes own reports only).
  if (status === "STOLEN" || status === "LOST") await Promise.all(owned.map((p) => linkReport(p.id, record.id)));
  return { closed, ownerIds };
}
