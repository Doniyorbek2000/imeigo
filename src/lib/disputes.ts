import { prisma } from "./prisma";
import { makeId, recordMatchesImei, withDb, type StoredDispute } from "./store";

const OPEN_LIST_SIZE = 100;

export interface DisputeWithRecord extends StoredDispute {
  storeName: string | null;
  recordStatus: string | null;
}

/** A phone owner says a record is wrong ("already paid", "wrong IMEI"). Links the active record if any. */
export async function createDispute(input: { imei: string; phone: string; message: string }) {
  return withDb<StoredDispute>(
    async () => {
      const record = await prisma.imeiRecord.findFirst({
        where: { OR: [{ imei: input.imei }, { imei2: input.imei }], moderationStatus: "APPROVED" },
        orderBy: { reportedDate: "desc" },
        select: { id: true },
      });
      const row = await prisma.dispute.create({
        data: { ...input, imeiRecordId: record?.id ?? null },
      });
      return toStored(row);
    },
    (db) => {
      const record = db.imeiRecords.find(
        (r) => r.moderationStatus === "APPROVED" && recordMatchesImei(r, input.imei)
      );
      const dispute: StoredDispute = {
        id: makeId("disp"),
        ...input,
        imeiRecordId: record?.id ?? null,
        status: "OPEN",
        createdAt: new Date().toISOString(),
        resolvedAt: null,
      };
      db.disputes = [dispute, ...(db.disputes ?? [])];
      return { result: dispute, dirty: true };
    }
  );
}

/** Open disputes, newest first, with the disputed record's store for the admin. */
export async function listOpenDisputes() {
  return withDb<DisputeWithRecord[]>(
    async () => {
      const rows = await prisma.dispute.findMany({
        where: { status: "OPEN" },
        orderBy: { createdAt: "desc" },
        take: OPEN_LIST_SIZE,
      });
      const ids = rows.map((r) => r.imeiRecordId).filter((id): id is string => Boolean(id));
      const records = await prisma.imeiRecord.findMany({
        where: { id: { in: ids } },
        select: { id: true, storeName: true, status: true },
      });
      const byId = new Map(records.map((r) => [r.id, r]));
      return rows.map((r) => {
        const rec = r.imeiRecordId ? byId.get(r.imeiRecordId) : undefined;
        return { ...toStored(r), storeName: rec?.storeName ?? null, recordStatus: rec?.status ?? null };
      });
    },
    (db) => ({
      result: (db.disputes ?? [])
        .filter((d) => d.status === "OPEN")
        .slice(0, OPEN_LIST_SIZE)
        .map((d) => {
          const rec = db.imeiRecords.find((r) => r.id === d.imeiRecordId);
          return { ...d, storeName: rec?.storeName ?? null, recordStatus: rec?.status ?? null };
        }),
    })
  );
}

/** Marks a dispute handled. Returns false if it does not exist. */
export async function resolveDispute(id: string) {
  return withDb<boolean>(
    async () => {
      const { count } = await prisma.dispute.updateMany({
        where: { id },
        data: { status: "RESOLVED", resolvedAt: new Date() },
      });
      return count > 0;
    },
    (db) => {
      const dispute = (db.disputes ?? []).find((d) => d.id === id);
      if (!dispute) return { result: false };
      dispute.status = "RESOLVED";
      dispute.resolvedAt = new Date().toISOString();
      return { result: true, dirty: true };
    }
  );
}

function toStored(r: {
  id: string;
  imei: string;
  imeiRecordId: string | null;
  phone: string;
  message: string;
  status: string;
  createdAt: Date;
  resolvedAt: Date | null;
}): StoredDispute {
  return {
    id: r.id,
    imei: r.imei,
    imeiRecordId: r.imeiRecordId,
    phone: r.phone,
    message: r.message,
    status: r.status === "RESOLVED" ? "RESOLVED" : "OPEN",
    createdAt: r.createdAt.toISOString(),
    resolvedAt: r.resolvedAt?.toISOString() ?? null,
  };
}
