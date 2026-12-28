/** Late payers: how late, how much, and what the store has done about it. */
import crypto from "crypto";
import { DAY_MS, effectivePaymentStatus, tashkentDay, tashkentDayStart } from "./payment-due";
import { prisma } from "./prisma";
import {
  getStoreDevices, withDb, writeDemoDb,
  type CollectionKind, type StoredCollectionNote, type StoredPaymentSchedule,
} from "./store";

export const COLLECTION_KINDS: CollectionKind[] = ["CALL", "VISIT", "PROMISE", "NOTE"];

export type PromiseState = "WAITING" | "KEPT" | "BROKEN";

export interface CollectionRow {
  deviceId: string;
  customerName: string;
  customerPhone: string;
  model: string;
  status: string;
  /** Full days since the oldest unpaid due day; 0 = nothing late (listed for its open promise). */
  daysLate: number;
  overdue: number;
  lastNote: { kind: CollectionKind; text: string; author: string; createdAt: string } | null;
  promise: { date: string; state: PromiseState } | null;
}

/** A promise is kept when any payment arrived after it was given and before its day ended. */
export function promiseState(
  note: Pick<StoredCollectionNote, "createdAt" | "promiseDate">,
  payments: Pick<StoredPaymentSchedule, "paidAt">[],
  now = Date.now()
): PromiseState {
  const end = tashkentDayStart(Date.parse(note.promiseDate!)) + DAY_MS;
  const given = Date.parse(note.createdAt);
  const isKept = payments.some((p) => p.paidAt !== null && Date.parse(p.paidAt) >= given && Date.parse(p.paidAt) < end);
  if (isKept) return "KEPT";
  return now < end ? "WAITING" : "BROKEN";
}

function toNote(n: { id: string; deviceId: string; kind: string; text: string; promiseDate: Date | null; author: string; createdAt: Date }): StoredCollectionNote {
  return { ...n, kind: n.kind as CollectionKind, promiseDate: n.promiseDate?.toISOString() ?? null, createdAt: n.createdAt.toISOString() };
}

/** Newest first. */
export async function listCollectionNotes(deviceIds: string[]): Promise<StoredCollectionNote[]> {
  return withDb<StoredCollectionNote[]>(
    async () => (await prisma.collectionNote.findMany({ where: { deviceId: { in: deviceIds } }, orderBy: { createdAt: "desc" } })).map(toNote),
    (db) => {
      const ids = new Set(deviceIds);
      return (db.collectionNotes ?? []).filter((n) => ids.has(n.deviceId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
  );
}

export async function addCollectionNote(data: {
  deviceId: string; kind: CollectionKind; text: string; promiseDate: Date | null; author: string;
}): Promise<StoredCollectionNote> {
  return withDb<StoredCollectionNote>(
    async () => toNote(await prisma.collectionNote.create({ data })),
    (db) => {
      const note: StoredCollectionNote = {
        ...data, id: crypto.randomUUID(), promiseDate: data.promiseDate?.toISOString() ?? null, createdAt: new Date().toISOString(),
      };
      db.collectionNotes = [...(db.collectionNotes ?? []), note];
      writeDemoDb(db);
      return note;
    }
  );
}

/** Everyone who is late, plus promises whose day has not ended. Longest late first. */
export async function collectionRows(storeId: string, now = Date.now()): Promise<CollectionRow[]> {
  const { devices, schedules } = await getStoreDevices(storeId);
  const open = devices.filter((d) => d.status !== "PAID_OFF");
  const notes = await listCollectionNotes(open.map((d) => d.id));
  return open
    .map((d): CollectionRow => {
      const plan = schedules.filter((s) => s.deviceId === d.id);
      const late = plan.filter((s) => effectivePaymentStatus(s, now) === "OVERDUE");
      const oldest = Math.min(...late.map((s) => Date.parse(s.dueDate)));
      const mine = notes.filter((n) => n.deviceId === d.id);
      const promise = mine.find((n) => n.promiseDate !== null);
      const last = mine[0];
      return {
        deviceId: d.id,
        customerName: d.customerName,
        customerPhone: d.customerPhone,
        model: d.model,
        status: d.status,
        daysLate: late.length > 0 ? Math.round((tashkentDayStart(now) - tashkentDayStart(oldest)) / DAY_MS) : 0,
        overdue: Math.min(late.reduce((sum, s) => sum + s.amount, 0), Math.max(0, d.totalDebt - d.paidAmount)),
        lastNote: last ? { kind: last.kind, text: last.text, author: last.author, createdAt: last.createdAt } : null,
        promise: promise ? { date: promise.promiseDate!, state: promiseState(promise, plan, now) } : null,
      };
    })
    .filter((r) => r.daysLate > 0 || r.promise?.state === "WAITING")
    .sort((a, b) => b.daysLate - a.daysLate);
}

export interface DailyReport {
  newSales: { count: number; sum: number };
  payments: { count: number; sum: number };
  overdue: { count: number; sum: number };
  tomorrow: { count: number; sum: number };
  promises: { total: number; kept: number };
  /** Paid at once in the shop today; empty for stores that do not use it. */
  cashSales: { count: number; sum: number };
}

export async function dailyReport(storeId: string, now = Date.now()): Promise<DailyReport> {
  const { devices, schedules } = await getStoreDevices(storeId);
  const [today, tomorrow] = [tashkentDay(now), tashkentDay(now + DAY_MS)];
  const total = (sums: number[]) => ({ count: sums.length, sum: sums.reduce((a, b) => a + b, 0) });
  const isOpen = new Set(devices.filter((d) => d.status !== "PAID_OFF").map((d) => d.id));
  const promised = (await listCollectionNotes(devices.map((d) => d.id))).filter((n) => n.promiseDate && tashkentDay(Date.parse(n.promiseDate)) === today);
  const kept = promised.filter((n) => promiseState(n, schedules.filter((s) => s.deviceId === n.deviceId), now) === "KEPT");
  const start = tashkentDayStart(now);
  const sales = await withDb(
    () => prisma.sale.findMany({ where: { storeId, kind: "CASH", returnedAt: null, createdAt: { gte: new Date(start), lt: new Date(start + DAY_MS) } }, select: { price: true, qty: true } }),
    () => []
  );
  return {
    cashSales: total(sales.map((s) => s.price * s.qty)),
    newSales: total(devices.filter((d) => tashkentDay(Date.parse(d.createdAt)) === today).map((d) => d.totalDebt)),
    payments: total(schedules.filter((s) => s.status === "PAID" && s.paidAt && tashkentDay(Date.parse(s.paidAt)) === today).map((s) => s.amount)),
    overdue: total((await collectionRows(storeId, now)).filter((r) => r.daysLate > 0).map((r) => r.overdue)),
    tomorrow: total(schedules.filter((s) => s.status !== "PAID" && isOpen.has(s.deviceId) && tashkentDay(Date.parse(s.dueDate)) === tomorrow).map((s) => s.amount)),
    promises: { total: promised.length, kept: kept.length },
  };
}
