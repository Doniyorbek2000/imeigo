import { prisma } from "./prisma";
import { normalizeUzPhone } from "./owner";
import { makeId, recordMatchesImei, withDb } from "./store";

/** "Topib olingan telefon": a finder leaves their contact; the owner of a published STOLEN/LOST record is told. */


export interface StoredFoundReport {
  id: string;
  imei: string;
  imeiRecordId: string | null;
  ownerUserId: string | null;
  finderName: string;
  finderPhone: string;
  message: string | null;
  status: "OPEN" | "CLOSED";
  createdAt: string;
  closedAt: string | null;
}

/** Admin view: the report plus the matched record and its owner's contact. */
export interface FoundReportView extends StoredFoundReport {
  brand: string | null;
  model: string | null;
  recordStatus: string | null;
  ownerName: string | null;
  ownerPhone: string | null;
}

const LOST_STATUSES = ["STOLEN", "LOST"] as const;

/** The published theft/loss record for this IMEI (either SIM slot), if any. */
async function findPublishedLostRecord(imei: string) {
  const { data } = await withDb<{ id: string; submittedById: string | null; brand: string | null; model: string | null } | null>(
    async () =>
      prisma.imeiRecord.findFirst({
        where: { OR: [{ imei }, { imei2: imei }], moderationStatus: "APPROVED", status: { in: [...LOST_STATUSES] } },
        orderBy: { createdAt: "desc" },
        select: { id: true, submittedById: true, brand: true, model: true },
      }),
    (db) => {
      const r = db.imeiRecords
        .filter((x) => recordMatchesImei(x, imei) && x.moderationStatus === "APPROVED" && (LOST_STATUSES as readonly string[]).includes(x.status))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
      return { result: r ? { id: r.id, submittedById: r.submittedById, brand: r.brand, model: r.model } : null };
    },
  );
  return data;
}

export interface LostPhoneContact {
  name: string;
  phones: string[]; // "+998901234567": the owner's extra (second SIM) number first, then the main one
  device: string | null;
}

/** "+998…" for a stored number, or null when it is not an Uzbek mobile number. */
function plusPhone(raw: string | null | undefined): string | null {
  const phone12 = raw ? normalizeUzPhone(raw) : null;
  return phone12 ? `+${phone12}` : null;
}

/**
 * Who to call about a found phone: its owner's name and both numbers, for a phone published as LOST or STOLEN.
 * User's choice, 2026-12-24 (replaces "LOST only, extra number only" of 2026-12-15/18).
 */
export async function findLostPhoneContact(imei: string): Promise<LostPhoneContact | null> {
  const { data } = await withDb<LostPhoneContact | null>(
    async () => {
      const record = await prisma.imeiRecord.findFirst({
        where: { OR: [{ imei }, { imei2: imei }], moderationStatus: "APPROVED", status: { in: [...LOST_STATUSES] } },
        orderBy: { createdAt: "desc" },
        select: { id: true, brand: true, model: true, contactInfo: true, submittedBy: { select: { name: true, phone: true } } },
      });
      if (!record) return null;
      const owned = await prisma.ownedPhone.findFirst({
        where: { reportRecordId: record.id },
        select: { holderName: true, holderPhone: true, backupPhone: true, user: { select: { name: true, phone: true } } },
      });
      return contactOf(record, owned ?? null, record.submittedBy);
    },
    (db) => {
      const record = db.imeiRecords
        .filter((r) => recordMatchesImei(r, imei) && r.moderationStatus === "APPROVED" && (LOST_STATUSES as readonly string[]).includes(r.status))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
      if (!record) return { result: null };
      const owned = (db.ownedPhones ?? []).find((p) => p.reportRecordId === record.id);
      const ownerUser = db.users.find((u) => u.id === (owned?.userId ?? record.submittedById));
      return {
        result: contactOf(record, owned ? { ...owned, user: ownerUser ?? null } : null, owned ? null : (ownerUser ?? null)),
      };
    },
  );
  return data;
}

function contactOf(
  record: { brand: string | null; model: string | null; contactInfo: string | null },
  owned: { holderName?: string | null; holderPhone?: string | null; backupPhone?: string | null; user: { name: string; phone?: string | null } | null } | null,
  reporter: { name: string; phone?: string | null } | null,
): LostPhoneContact | null {
  const name = owned?.holderName || owned?.user?.name || reporter?.name || "";
  // The numbers typed on the report form: contactLine() stores "main · extra".
  const [typedMain, typedExtra] = (record.contactInfo ?? "").split("·").map((s) => s.trim());
  // Extra numbers first: the main SIM is often inside the found phone itself.
  const candidates = [owned?.backupPhone, typedExtra, owned?.holderPhone ?? owned?.user?.phone ?? reporter?.phone, typedMain];
  const phones = [...new Set(candidates.map(plusPhone).filter((p): p is string => Boolean(p)))];
  if (!phones.length) return null;
  return { name, phones, device: [record.brand, record.model].filter(Boolean).join(" ") || null };
}

export async function createFoundReport(input: {
  imei: string;
  finderName: string;
  finderPhone: string;
  message: string | null;
}): Promise<{ report: StoredFoundReport; matched: boolean; device: string | null; ownerBackup12: string | null }> {
  const record = await findPublishedLostRecord(input.imei);
  const base = {
    imei: input.imei,
    imeiRecordId: record?.id ?? null,
    ownerUserId: record?.submittedById ?? null,
    finderName: input.finderName,
    finderPhone: input.finderPhone,
    message: input.message,
  };
  const { data: report } = await withDb<StoredFoundReport>(
    async () => {
      const row = await prisma.foundReport.create({ data: base });
      return { ...row, status: "OPEN" as const, createdAt: row.createdAt.toISOString(), closedAt: null };
    },
    (db) => {
      const row: StoredFoundReport = { id: makeId("fnd"), ...base, status: "OPEN", createdAt: new Date().toISOString(), closedAt: null };
      db.foundReports = [row, ...(db.foundReports ?? [])];
      return { result: row, dirty: true };
    },
  );
  const device = record ? [record.brand, record.model].filter(Boolean).join(" ") || null : null;
  return { report, matched: Boolean(record), device, ownerBackup12: record ? await backupPhone12(record.id) : null };
}

/**
 * The owner's second SIM for a lost/stolen record, as 998XXXXXXXXX, or null. Never the main number: that SIM is
 * usually inside the found (or stolen) phone itself. User's choice, 2026-12-22.
 */
async function backupPhone12(recordId: string): Promise<string | null> {
  const { data } = await withDb<string | null>(
    async () => (await prisma.ownedPhone.findFirst({ where: { reportRecordId: recordId }, select: { backupPhone: true } }))?.backupPhone ?? null,
    (db) => ({ result: (db.ownedPhones ?? []).find((p) => p.reportRecordId === recordId)?.backupPhone ?? null }),
  );
  return data ? normalizeUzPhone(data) : null;
}

export async function listFoundReports(status: "OPEN" | "ALL", limit = 100): Promise<FoundReportView[]> {
  const { data } = await withDb<FoundReportView[]>(
    async () => {
      const rows = await prisma.foundReport.findMany({
        where: status === "OPEN" ? { status: "OPEN" } : undefined,
        orderBy: { createdAt: "desc" },
        take: limit,
      });
      const recordIds = rows.map((r) => r.imeiRecordId).filter((x): x is string => Boolean(x));
      const userIds = rows.map((r) => r.ownerUserId).filter((x): x is string => Boolean(x));
      const [records, users] = await Promise.all([
        prisma.imeiRecord.findMany({ where: { id: { in: recordIds } }, select: { id: true, brand: true, model: true, status: true, contactInfo: true } }),
        prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true, phone: true } }),
      ]);
      const rec = new Map(records.map((r) => [r.id, r]));
      const usr = new Map(users.map((u) => [u.id, u]));
      return rows.map((r) => {
        const record = r.imeiRecordId ? rec.get(r.imeiRecordId) : undefined;
        const owner = r.ownerUserId ? usr.get(r.ownerUserId) : undefined;
        return {
          ...r,
          status: r.status === "CLOSED" ? ("CLOSED" as const) : ("OPEN" as const),
          createdAt: r.createdAt.toISOString(),
          closedAt: r.closedAt?.toISOString() ?? null,
          brand: record?.brand ?? null,
          model: record?.model ?? null,
          recordStatus: record?.status ?? null,
          ownerName: owner?.name ?? null,
          ownerPhone: record?.contactInfo ?? owner?.phone ?? null, // the record keeps the reporter's numbers, extra one included
        };
      });
    },
    (db) => ({
      result: (db.foundReports ?? [])
        .filter((r) => status === "ALL" || r.status === "OPEN")
        .slice(0, limit)
        .map((r) => {
          const record = db.imeiRecords.find((x) => x.id === r.imeiRecordId);
          const owner = db.users.find((u) => u.id === r.ownerUserId);
          return {
            ...r,
            brand: record?.brand ?? null,
            model: record?.model ?? null,
            recordStatus: record?.status ?? null,
            ownerName: owner?.name ?? null,
            ownerPhone: record?.contactInfo ?? owner?.phone ?? null, // the record keeps the reporter's numbers, extra one included
          };
        }),
    }),
  );
  return data;
}

export async function closeFoundReport(id: string): Promise<boolean> {
  const { data } = await withDb<boolean>(
    async () => (await prisma.foundReport.updateMany({ where: { id, status: "OPEN" }, data: { status: "CLOSED", closedAt: new Date() } })).count > 0,
    (db) => {
      const list = db.foundReports ?? [];
      const idx = list.findIndex((r) => r.id === id && r.status === "OPEN");
      if (idx < 0) return { result: false };
      db.foundReports = list.map((r, i) => (i === idx ? { ...r, status: "CLOSED", closedAt: new Date().toISOString() } : r));
      return { result: true, dirty: true };
    },
  );
  return data;
}

/** The finder reports about phones this user reported lost, newest first (for their notifications screen). */
export async function listFoundReportsForOwner(userId: string): Promise<StoredFoundReport[]> {
  const { data } = await withDb<StoredFoundReport[]>(
    async () =>
      (await prisma.foundReport.findMany({ where: { ownerUserId: userId }, orderBy: { createdAt: "desc" }, take: 20 })).map((r) => ({
        ...r,
        status: r.status === "CLOSED" ? ("CLOSED" as const) : ("OPEN" as const),
        createdAt: r.createdAt.toISOString(),
        closedAt: r.closedAt?.toISOString() ?? null,
      })),
    (db) => ({ result: (db.foundReports ?? []).filter((r) => r.ownerUserId === userId).slice(0, 20) }),
  );
  return data;
}
