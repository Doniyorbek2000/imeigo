import { prisma } from "./prisma";
import { createImeiReport, makeId, withDb, type StoredImeiRecord } from "./store";
import { decodeTac } from "./tac-db";
import type { ReportStatus } from "./community-report";

/**
 * A stolen/lost report without an IMEI. Buyers check by IMEI, so it cannot warn anyone on its own: an admin finds
 * the IMEI (box, receipt, operator, Google/Apple account) and turns it into a published record.
 */

export interface StoredLostTicket {
  id: string;
  status: ReportStatus;
  model: string;
  ownerName: string;
  phone: string;
  extraPhone: string | null;
  description: string;
  caseNumber: string | null;
  submittedById: string | null;
  state: "OPEN" | "DONE" | "CLOSED";
  recordId: string | null;
  createdAt: string;
  closedAt: string | null;
}

export type LostTicketInput = Pick<StoredLostTicket, "status" | "model" | "ownerName" | "phone" | "extraPhone" | "description" | "caseNumber" | "submittedById">;

type Row = Omit<StoredLostTicket, "status" | "state" | "createdAt" | "closedAt"> & { status: string; state: string; createdAt: Date; closedAt: Date | null };

const toStored = (r: Row): StoredLostTicket => ({
  ...r,
  status: r.status as ReportStatus,
  state: r.state as StoredLostTicket["state"],
  createdAt: r.createdAt.toISOString(),
  closedAt: r.closedAt?.toISOString() ?? null,
});

export async function createLostTicket(input: LostTicketInput): Promise<StoredLostTicket> {
  const { data } = await withDb<StoredLostTicket>(
    async () => toStored(await prisma.lostTicket.create({ data: input })),
    (db) => {
      const row: StoredLostTicket = { id: makeId("lst"), ...input, state: "OPEN", recordId: null, createdAt: new Date().toISOString(), closedAt: null };
      db.lostTickets = [row, ...(db.lostTickets ?? [])];
      return { result: row, dirty: true };
    }
  );
  return data;
}

export async function listOpenLostTickets(limit = 100): Promise<StoredLostTicket[]> {
  const { data } = await withDb<StoredLostTicket[]>(
    async () => (await prisma.lostTicket.findMany({ where: { state: "OPEN" }, orderBy: { createdAt: "desc" }, take: limit })).map(toStored),
    (db) => ({ result: (db.lostTickets ?? []).filter((t) => t.state === "OPEN").slice(0, limit) })
  );
  return data;
}

/** Contact line an admin (and the found-phone flow) sees on the record: the main number, then the extra one. */
export const contactLine = (phone: string, extraPhone: string | null) => (extraPhone ? `${phone} · ${extraPhone}` : phone);

/** Closes the ticket without a record ("DONE" with a record when the admin found the IMEI). */
async function finish(id: string, state: "DONE" | "CLOSED", recordId: string | null): Promise<boolean> {
  const { data } = await withDb<boolean>(
    async () => (await prisma.lostTicket.updateMany({ where: { id, state: "OPEN" }, data: { state, recordId, closedAt: new Date() } })).count === 1,
    (db) => {
      const list = db.lostTickets ?? [];
      if (!list.some((t) => t.id === id && t.state === "OPEN")) return { result: false };
      db.lostTickets = list.map((t) => (t.id === id ? { ...t, state, recordId, closedAt: new Date().toISOString() } : t));
      return { result: true, dirty: true };
    }
  );
  return data;
}

export const closeLostTicket = (id: string) => finish(id, "CLOSED", null);

/** The admin found the IMEI: publish the ticket as an approved STOLEN/LOST record and close it. */
export async function resolveLostTicket(id: string, imei: string, adminName: string): Promise<StoredImeiRecord | null> {
  const ticket = (await listOpenLostTickets(500)).find((t) => t.id === id);
  if (!ticket) return null;
  const tac = decodeTac(imei);
  const { data: record } = await createImeiReport({
    imei,
    tac: tac.tac,
    brand: tac.brand,
    model: tac.recognized ? tac.model : ticket.model,
    status: ticket.status,
    moderationStatus: "APPROVED",
    sourceType: "COMMUNITY",
    storeName: null,
    contactInfo: contactLine(ticket.phone, ticket.extraPhone),
    description: `${ticket.description}\n(${ticket.ownerName}, ${ticket.model}; IMEI admin topdi: ${adminName})`,
    proofUrl: null,
    contractNumber: ticket.caseNumber,
    submittedById: ticket.submittedById,
  });
  // A second admin resolving the same ticket at once leaves an extra record; the state guard keeps the ticket single.
  await finish(id, "DONE", record.id);
  return record;
}
