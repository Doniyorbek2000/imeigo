/** People who asked but have not bought yet, and past customers by group. PostgreSQL only, like the shop. */
import { collectionRows } from "./collections";
import { prisma } from "./prisma";
import { ShopError } from "./shop";

export const LEAD_STAGES = ["NEW", "CONTACTED", "COMING", "WON", "LOST"] as const;
export const LEAD_SOURCES = ["FORM", "INSTAGRAM", "TELEGRAM", "CALL", "VISIT", "OTHER"] as const;
export type LeadStage = (typeof LEAD_STAGES)[number];

const MAX_LISTED = 500;
const DAY_MS = 24 * 60 * 60 * 1000;
const DONE_KEPT_MS = 60 * DAY_MS;

export interface NewLead {
  storeId: string;
  name: string;
  phone: string;
  source: string;
  note: string;
}

/** The same number asking again reopens its lead instead of making a second one. True when it is a new lead. */
export async function addLead(lead: NewLead): Promise<boolean> {
  const { storeId, phone, name, note, source } = lead;
  const open = await prisma.lead.findFirst({ where: { storeId, phone, stage: { notIn: ["WON", "LOST"] } } });
  if (!open) {
    await prisma.lead.create({ data: lead });
    return true;
  }
  await prisma.lead.update({ where: { id: open.id }, data: { name, source, note: [note, open.note].filter(Boolean).join("\n").slice(0, 1000) } });
  return false;
}

export async function updateLead(storeId: string, id: string, data: { stage?: LeadStage; note?: string; author: string }): Promise<void> {
  const { count } = await prisma.lead.updateMany({ where: { id, storeId }, data });
  if (count === 0) throw new ShopError("Murojaat topilmadi");
}

export async function listLeads(storeId: string, now = Date.now()) {
  const rows = await prisma.lead.findMany({
    where: { storeId, OR: [{ stage: { notIn: ["WON", "LOST"] } }, { updatedAt: { gte: new Date(now - DONE_KEPT_MS) } }] },
    orderBy: { createdAt: "desc" }, take: MAX_LISTED,
  });
  return rows.map((l) => ({ id: l.id, name: l.name, phone: l.phone, source: l.source, stage: l.stage as LeadStage, note: l.note, author: l.author, createdAt: l.createdAt.toISOString() }));
}

/** Installment customers, one row a phone number. GOOD = paid everything off and owes nothing now. */
export async function listCustomers(storeId: string) {
  const [devices, late] = await Promise.all([
    prisma.device.findMany({ where: { storeId }, orderBy: { createdAt: "desc" }, select: { id: true, customerName: true, customerPhone: true, model: true, status: true, totalDebt: true, downPayment: true } }),
    collectionRows(storeId),
  ]);
  const lateIds = new Set(late.filter((r) => r.daysLate > 0).map((r) => r.deviceId));
  const people = new Map<string, typeof devices>();
  for (const d of devices) people.set(d.customerPhone, [...(people.get(d.customerPhone) ?? []), d]);
  return [...people].map(([phone, own]) => ({
    phone, name: own[0].customerName, models: own.map((d) => d.model), total: own.reduce((sum, d) => sum + d.totalDebt + d.downPayment, 0),
    segment: own.some((d) => lateIds.has(d.id)) ? ("LATE" as const) : own.every((d) => d.status === "PAID_OFF") ? ("GOOD" as const) : ("ACTIVE" as const),
  }));
}

export type LeadRow = Awaited<ReturnType<typeof listLeads>>[number];
export type CustomerRow = Awaited<ReturnType<typeof listCustomers>>[number];

/** The store behind a public request form, or null. */
export async function formStore(storeId: string): Promise<{ name: string; city: string } | null> {
  return prisma.store.findFirst({ where: { id: storeId, isVerified: true }, select: { name: true, city: true } });
}
