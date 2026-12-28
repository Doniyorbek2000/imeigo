/** Attendance and pay of store staff. PostgreSQL only, like the shop. */
import type { SalaryEntry } from "@prisma/client";
import { monthRange } from "./finance";
import { tashkentDay } from "./payment-due";
import { prisma } from "./prisma";
import { addMove, isOwnBranch, NO_SHIFT, ShopError } from "./shop";
import { STAFF_ROLES } from "./staff";

const RADIUS_M = 150;
/** A worse fix than this proves nothing about being in the shop. */
const MAX_ACCURACY_M = 200;
/** A shift that runs past midnight is still ended by the same person. */
const MAX_SHIFT_MS = 16 * 60 * 60 * 1000;
const MINUTE_MS = 60_000;
const EARTH_M = 6_371_000;

export interface Point {
  latitude: number;
  longitude: number;
  accuracy: number;
}

export function distanceM(a: Pick<Point, "latitude" | "longitude">, b: Pick<Point, "latitude" | "longitude">): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const h =
    Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(rad(b.longitude - a.longitude) / 2) ** 2;
  return 2 * EARTH_M * Math.asin(Math.sqrt(h));
}

/** Minutes after "HH:MM" in Tashkent; 0 when in time or when the store has no starting hour. */
export function lateMinutes(workStart: string | null, now: number): number {
  if (!workStart) return 0;
  return Math.max(0, Math.floor((now - Date.parse(`${tashkentDay(now)}T${workStart}:00+05:00`)) / MINUTE_MS));
}

async function shopPoint(storeId: string, branchId: string | null) {
  const select = { latitude: true, longitude: true };
  const row = branchId
    ? await prisma.branch.findUnique({ where: { id: branchId }, select })
    : await prisma.store.findUnique({ where: { id: storeId }, select });
  return row?.latitude != null && row.longitude != null ? { latitude: row.latitude, longitude: row.longitude } : null;
}

/** The person's own position is compared and forgotten; only the fact of being there is kept. */
async function checkPlace(storeId: string, branchId: string | null, at: Point | null): Promise<void> {
  const shop = await shopPoint(storeId, branchId);
  if (!shop) return;
  if (!at) throw new ShopError("Joylashuvga ruxsat bering: do'konda ekaningiz tekshiriladi");
  if (at.accuracy > MAX_ACCURACY_M) throw new ShopError("Joylashuv aniq emas. GPS'ni yoqib, qayta urinib ko'ring");
  const distance = distanceM(shop, at);
  if (distance > RADIUS_M + at.accuracy) throw new ShopError(`Siz do'kondan ${Math.round(distance)} metr uzoqdasiz`);
}

interface Worker {
  storeId: string;
  userId: string;
  branchId: string | null;
}

export async function startDay(w: Worker, at: Point | null, now = Date.now()): Promise<void> {
  await checkPlace(w.storeId, w.branchId, at);
  const store = await prisma.store.findUniqueOrThrow({ where: { id: w.storeId }, select: { workStart: true, lateFine: true } });
  const late = lateMinutes(store.workStart, now);
  try {
    await prisma.workDay.create({ data: { ...w, day: tashkentDay(now), startedAt: new Date(now), lateMinutes: late, fine: late > 0 ? store.lateFine : 0 } });
  } catch (err) {
    if ((err as { code?: string } | null)?.code === "P2002") throw new ShopError("Bugun ish boshlangani allaqachon yozilgan");
    throw err;
  }
}

export async function endDay(w: Worker, at: Point | null, now = Date.now()): Promise<void> {
  await checkPlace(w.storeId, w.branchId, at);
  const open = await prisma.workDay.findFirst({ where: { userId: w.userId, endedAt: null, startedAt: { gte: new Date(now - MAX_SHIFT_MS) } }, orderBy: { startedAt: "desc" } });
  const { count } = open ? await prisma.workDay.updateMany({ where: { id: open.id, endedAt: null }, data: { endedAt: new Date(now) } }) : { count: 0 };
  if (count === 0) throw new ShopError("Ish boshlangani yozilmagan");
}

export async function setWorkRules(storeId: string, rules: { workStart: string | null; lateFine: number }): Promise<void> {
  await prisma.store.update({ where: { id: storeId }, data: rules });
}

/** The owner stands in the shop and saves its place; null forgets it. */
export async function setShopPoint(storeId: string, branchId: string | null, at: Point | null): Promise<void> {
  if (!(await isOwnBranch(storeId, branchId))) throw new ShopError("Filial topilmadi");
  if (at && at.accuracy > MAX_ACCURACY_M) throw new ShopError("Joylashuv aniq emas. GPS'ni yoqib, qayta urinib ko'ring");
  const data = { latitude: at?.latitude ?? null, longitude: at?.longitude ?? null };
  if (branchId) await prisma.branch.update({ where: { id: branchId }, data });
  else await prisma.store.update({ where: { id: storeId }, data });
}

// ─── Pay ──────────────────────────────────────────────────────────────────────

export interface PayTerms {
  /** So'm a month, so'm a worked day, and a share (1% = 100) of own sales (seller) or of payments taken (collector). */
  monthPay: number;
  dayPay: number;
  bonusBps: number;
}

export async function setPayTerms(storeId: string, userId: string, terms: PayTerms): Promise<void> {
  const { count } = await prisma.user.updateMany({ where: { id: userId, storeId, role: { in: STAFF_ROLES } }, data: terms });
  if (count === 0) throw new ShopError("Xodim topilmadi");
}

/** Bonus, fine or a payout. A payout is also a salary expense, taken from the open till when `isFromTill`. */
export async function addSalaryEntry(
  e: Pick<SalaryEntry, "storeId" | "userId" | "month" | "kind" | "amount" | "note" | "author">,
  till: { branchId: string | null } | null
): Promise<void> {
  const person = await prisma.user.findFirst({ where: { id: e.userId, storeId: e.storeId, role: { in: STAFF_ROLES } } });
  if (!person) throw new ShopError("Xodim topilmadi");
  await prisma.$transaction(async (tx) => {
    let expenseId: string | null = null;
    if (e.kind === "PAYOUT") {
      const note = [person.name, e.note].filter(Boolean).join(": ");
      if (till && !(await addMove(tx, { storeId: e.storeId, branchId: till.branchId }, { kind: "OUT", method: "CASH", amount: -e.amount, note: `Oylik: ${note}`, author: e.author }))) {
        throw new ShopError(NO_SHIFT);
      }
      const expense = await tx.expense.create({
        data: { storeId: e.storeId, category: "SALARY", amount: e.amount, note, author: e.author, spentOn: new Date(), isFromTill: till !== null },
      });
      expenseId = expense.id;
    }
    await tx.salaryEntry.create({ data: { ...e, expenseId } });
  });
}

export async function removeSalaryEntry(storeId: string, id: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const entry = await tx.salaryEntry.findFirst({ where: { id, storeId } });
    if (!entry) throw new ShopError("Yozuv topilmadi");
    await tx.salaryEntry.delete({ where: { id } });
    if (!entry.expenseId) return;
    const { count } = await tx.expense.deleteMany({ where: { id: entry.expenseId, isFromTill: false } });
    if (count === 0) throw new ShopError("Kassadan berilgan oylikni o'chirib bo'lmaydi");
  });
}

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

/** Pay sheet of a month for all staff, or for one person. shortcut: uses today's pay terms for past months too; keep a history of terms if stores ask for it. */
export async function paySheet(storeId: string, month: string, onlyUserId?: string) {
  const range = monthRange(month);
  if (!range) throw new ShopError("Oy noto'g'ri");
  const during = { gte: range.from, lt: range.to };
  const people = await prisma.user.findMany({
    where: { storeId, role: { in: STAFF_ROLES }, ...(onlyUserId ? { id: onlyUserId } : {}) }, orderBy: { createdAt: "asc" },
  });
  const ids = people.map((p) => p.id);
  const [days, sales, payments, entries] = await Promise.all([
    prisma.workDay.findMany({ where: { userId: { in: ids }, day: { startsWith: `${month}-` } }, orderBy: { day: "desc" } }),
    prisma.sale.findMany({ where: { storeId, sellerId: { in: ids }, createdAt: during, returnedAt: null }, select: { sellerId: true, price: true, qty: true } }),
    prisma.paymentSchedule.findMany({ where: { takenById: { in: ids }, status: "PAID", paidAt: during, device: { storeId } }, select: { takenById: true, amount: true } }),
    prisma.salaryEntry.findMany({ where: { storeId, userId: { in: ids }, month }, orderBy: { createdAt: "desc" } }),
  ]);
  return people.map((p) => {
    const mine = days.filter((d) => d.userId === p.id);
    const own = entries.filter((e) => e.userId === p.id);
    const kind = (k: string) => sum(own.filter((e) => e.kind === k).map((e) => e.amount));
    const sold = sum(sales.filter((s) => s.sellerId === p.id).map((s) => s.price * s.qty));
    const collected = sum(payments.filter((s) => s.takenById === p.id).map((s) => s.amount));
    const base = p.monthPay + p.dayPay * mine.length;
    const share = Math.round(((p.role === "STORE_SELLER" ? sold : collected) * p.bonusBps) / 10_000);
    const fines = kind("FINE") + sum(mine.map((d) => d.fine));
    const earned = base + share + kind("BONUS") - fines;
    return {
      userId: p.id, name: p.name ?? "", role: p.role, isDisabled: p.disabledAt !== null,
      terms: { monthPay: p.monthPay, dayPay: p.dayPay, bonusBps: p.bonusBps },
      daysWorked: mine.length,
      hours: Math.round(sum(mine.map((d) => (d.endedAt ? d.endedAt.getTime() - d.startedAt.getTime() : 0))) / 3_600_000),
      lateDays: mine.filter((d) => d.lateMinutes > 0).length,
      sold, collected, base, share, bonus: kind("BONUS"), fines, earned, paid: kind("PAYOUT"), left: earned - kind("PAYOUT"),
      entries: own.map((e) => ({ id: e.id, kind: e.kind, amount: e.amount, note: e.note, createdAt: e.createdAt.toISOString() })),
      days: mine.map((d) => ({ day: d.day, startedAt: d.startedAt.toISOString(), endedAt: d.endedAt?.toISOString() ?? null, lateMinutes: d.lateMinutes, fine: d.fine })),
    };
  });
}

export type PayRow = Awaited<ReturnType<typeof paySheet>>[number];

export async function workSettings(storeId: string) {
  const store = await prisma.store.findUniqueOrThrow({ where: { id: storeId }, include: { branches: { orderBy: { createdAt: "asc" } } } });
  const places = [{ id: "", name: "Asosiy do'kon", latitude: store.latitude }, ...store.branches];
  return {
    storeName: store.name, workStart: store.workStart, lateFine: store.lateFine,
    places: places.map((p) => ({ id: p.id, name: p.name, hasPoint: p.latitude !== null })),
  };
}

/** The person's day that can still be ended, or today's finished one. */
export async function currentDay(userId: string, now = Date.now()) {
  const day = await prisma.workDay.findFirst({ where: { userId }, orderBy: { startedAt: "desc" } });
  if (!day) return null;
  const isOpen = day.endedAt === null && day.startedAt.getTime() >= now - MAX_SHIFT_MS;
  if (!isOpen && day.day !== tashkentDay(now)) return null;
  return { startedAt: day.startedAt.toISOString(), endedAt: day.endedAt?.toISOString() ?? null, lateMinutes: day.lateMinutes };
}
