/**
 * A month of the store in money. Profit is counted on the day of the sale, also for installments; the money itself
 * arrives later, so what was really collected is shown apart. PostgreSQL only, like the shop.
 */
import { effectivePaymentStatus, parseDay, tashkentDay, tashkentDayStart } from "./payment-due";
import { prisma } from "./prisma";
import { ShopError } from "./shop";
import type { Sheet } from "./xlsx";
import { EXPENSE_CATEGORIES } from "./expense-categories";

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

/** [start, end) of "YYYY-MM" in Tashkent, or null. */
export function monthRange(month: string): { from: Date; to: Date } | null {
  const first = parseDay(`${month}-01`);
  if (!first) return null;
  const next = new Date(first);
  next.setUTCMonth(next.getUTCMonth() + 1);
  return { from: new Date(tashkentDayStart(first.getTime())), to: new Date(tashkentDayStart(next.getTime())) };
}

type Range = NonNullable<ReturnType<typeof monthRange>>;

async function monthRows(storeId: string, { from, to }: Range) {
  const during = { gte: from, lt: to };
  const [store, sales, expenses, payments, devices, bookedSales, branches] = await Promise.all([
    prisma.store.findUniqueOrThrow({ where: { id: storeId }, select: { name: true } }),
    prisma.sale.findMany({ where: { storeId, createdAt: during, returnedAt: null }, orderBy: { createdAt: "asc" } }),
    prisma.expense.findMany({ where: { storeId, spentOn: during }, orderBy: { spentOn: "asc" } }),
    prisma.paymentSchedule.findMany({
      where: { status: "PAID", paidAt: during, device: { storeId } }, orderBy: { paidAt: "asc" },
      include: { device: { select: { customerName: true, customerPhone: true, model: true, imei: true } } },
    }),
    prisma.device.findMany({ where: { storeId, createdAt: during }, select: { id: true, totalDebt: true, downPayment: true } }),
    prisma.sale.findMany({ where: { storeId, deviceId: { not: null } }, select: { deviceId: true } }),
    prisma.branch.findMany({ where: { storeId }, select: { id: true, name: true } }),
  ]);
  return { store, sales, expenses, payments, devices, booked: new Set(bookedSales.map((s) => s.deviceId)), branches };
}

type SaleRow = Awaited<ReturnType<typeof monthRows>>["sales"][number];

function groupSales(sales: SaleRow[], keyOf: (s: SaleRow) => string) {
  const groups = new Map<string, SaleRow[]>();
  for (const s of sales) groups.set(keyOf(s), [...(groups.get(keyOf(s)) ?? []), s]);
  return [...groups]
    .map(([name, rows]) => ({
      name, count: rows.length, revenue: sum(rows.map((s) => s.price * s.qty)), profit: sum(rows.map((s) => (s.price - s.cost) * s.qty)),
    }))
    .sort((a, b) => b.revenue - a.revenue);
}

export async function monthReport(storeId: string, range: Range) {
  const [rows, stock, open] = await Promise.all([
    monthRows(storeId, range),
    prisma.stockItem.findMany({ where: { storeId, qty: { gt: 0 } }, select: { cost: true, qty: true } }),
    prisma.device.findMany({ where: { storeId, status: { not: "PAID_OFF" } }, select: { totalDebt: true, paidAmount: true } }),
  ]);
  const { sales, expenses, payments, devices, booked, branches } = rows;
  const branchName = new Map(branches.map((b) => [b.id, b.name]));
  const revenue = sum(sales.map((s) => s.price * s.qty));
  const cost = sum(sales.map((s) => s.cost * s.qty));
  const spent = sum(expenses.map((e) => e.amount));
  // Sold on installments without being in stock: the price paid for it is unknown, so it cannot be in the profit.
  const unknown = devices.filter((d) => !booked.has(d.id));
  const collected = {
    cashSales: sum(sales.filter((s) => s.kind === "CASH").map((s) => s.price * s.qty)),
    downPayments: sum(devices.map((d) => d.downPayment)),
    installments: sum(payments.map((p) => p.amount)),
  };
  return {
    profit: { revenue, cost, gross: revenue - cost, expenses: spent, net: revenue - cost - spent },
    expensesByCategory: Object.entries(EXPENSE_CATEGORIES)
      .map(([category, label]) => ({ label, sum: sum(expenses.filter((e) => e.category === category).map((e) => e.amount)) }))
      .filter((c) => c.sum > 0),
    unknownCost: { count: unknown.length, sum: sum(unknown.map((d) => d.totalDebt + d.downPayment)) },
    collected: { ...collected, total: sum(Object.values(collected)) },
    now: { stockAtCost: sum(stock.map((i) => i.cost * i.qty)), receivables: sum(open.map((d) => Math.max(0, d.totalDebt - d.paidAmount))) },
    sellers: groupSales(sales, (s) => s.seller),
    branches: groupSales(sales, (s) => (s.branchId ? (branchName.get(s.branchId) ?? "Filial") : "Asosiy do'kon")),
    expenses: expenses
      .map((e) => ({ id: e.id, day: tashkentDay(e.spentOn.getTime()), category: EXPENSE_CATEGORIES[e.category] ?? e.category, amount: e.amount, note: e.note, author: e.author, isFromTill: e.isFromTill }))
      .reverse(),
  };
}

export type MonthReport = Awaited<ReturnType<typeof monthReport>>;

/** Paid outside the till (bank, own pocket). Till expenses are booked by moveCash. */
export async function addExpense(e: { storeId: string; category: string; amount: number; note: string; author: string; spentOn: Date }): Promise<void> {
  await prisma.expense.create({ data: e });
}

export async function removeExpense(storeId: string, id: string): Promise<void> {
  if (await prisma.salaryEntry.count({ where: { expenseId: id } })) throw new ShopError("Bu oylik to'lovi. Uni \"Jamoa\" sahifasida o'chiring.");
  const { count } = await prisma.expense.deleteMany({ where: { id, storeId, isFromTill: false } });
  if (count === 0) throw new ShopError("Kassadan qilingan chiqimni o'chirib bo'lmaydi. Xato bo'lsa, kassaga kirim qiling.");
}

const METHOD: Record<string, string> = { CASH: "Naqd", CARD: "Karta", TRANSFER: "O'tkazma" };
const localTime = (d: Date) => d.toLocaleString("ru-RU", { timeZone: "Asia/Tashkent", dateStyle: "short", timeStyle: "short" });

/** The month as an Excel workbook; debts and stock are as of now. */
export async function monthSheets(storeId: string, range: Range): Promise<Sheet[]> {
  const [report, rows, devices, stock] = await Promise.all([
    monthReport(storeId, range),
    monthRows(storeId, range),
    prisma.device.findMany({ where: { storeId, status: { not: "PAID_OFF" } }, include: { paymentSchedules: { where: { status: { not: "PAID" } }, orderBy: { dueDate: "asc" } } }, orderBy: { createdAt: "asc" } }),
    prisma.stockItem.findMany({ where: { storeId, qty: { gt: 0 } }, orderBy: { model: "asc" } }),
  ]);
  const branch = new Map(rows.branches.map((b) => [b.id, b.name]));
  const place = (id: string | null) => (id ? (branch.get(id) ?? "") : "Asosiy do'kon");
  const { profit, collected } = report;
  return [
    {
      name: "Foyda va zarar", head: ["Ko'rsatkich", "So'm"],
      rows: [
        ["Savdo tushumi", profit.revenue], ["Tannarx", -profit.cost], ["Yalpi foyda", profit.gross],
        ...report.expensesByCategory.map((c): [string, number] => [c.label, -c.sum]), ["Sof foyda", profit.net], ["", null],
        ["Tannarxi noma'lum nasiya (foydaga kirmagan)", report.unknownCost.sum], ["", null],
        ["Yig'ilgan pul: naqd savdo", collected.cashSales], ["Yig'ilgan pul: boshlang'ich to'lov", collected.downPayments],
        ["Yig'ilgan pul: nasiya to'lovlari", collected.installments], ["Jami yig'ilgan", collected.total],
      ],
    },
    {
      name: "Sotuvlar", head: ["Vaqt", "Tovar", "IMEI", "Soni", "Narx", "Summa", "Tannarx", "Foyda", "Turi", "Sotuvchi", "Filial"],
      rows: rows.sales.map((s) => [
        localTime(s.createdAt), s.model, s.imei, s.qty, s.price, s.price * s.qty, s.cost * s.qty, (s.price - s.cost) * s.qty,
        s.kind === "INSTALLMENT" ? "Nasiya" : (METHOD[s.method ?? ""] ?? ""), s.seller, place(s.branchId),
      ]),
    },
    {
      name: "Nasiya to'lovlari", head: ["Vaqt", "Mijoz", "Telefon", "Model", "IMEI", "Summa", "Manba"],
      rows: rows.payments.map((p) => [localTime(p.paidAt!), p.device.customerName, p.device.customerPhone, p.device.model, p.device.imei, p.amount, p.provider === "MANUAL" ? "Do'konda" : (p.provider ?? "")]),
    },
    {
      name: "Xarajatlar", head: ["Kun", "Turi", "Summa", "Izoh", "Kim", "Qayerdan"],
      rows: rows.expenses.map((e) => [tashkentDay(e.spentOn.getTime()), EXPENSE_CATEGORIES[e.category] ?? e.category, e.amount, e.note, e.author, e.isFromTill ? "Kassa" : "Boshqa"]),
    },
    {
      name: "Qarzdorlar", head: ["Mijoz", "Telefon", "Model", "IMEI", "Jami nasiya", "To'langan", "Qoldiq", "Muddati o'tgan", "Keyingi to'lov"],
      rows: devices.map((d) => {
        const left = Math.max(0, d.totalDebt - d.paidAmount);
        const late = sum(d.paymentSchedules.filter((s) => effectivePaymentStatus({ status: s.status, dueDate: s.dueDate.toISOString() }) === "OVERDUE").map((s) => s.amount));
        const next = d.paymentSchedules[0];
        return [d.customerName, d.customerPhone, d.model, d.imei, d.totalDebt, d.paidAmount, left, Math.min(late, left), next ? tashkentDay(next.dueDate.getTime()) : null];
      }),
    },
    {
      name: "Ombor", head: ["Tovar", "IMEI", "Soni", "Tannarx", "Narx", "Jami tannarx", "Ta'minotchi", "Filial"],
      rows: stock.map((i) => [i.model, i.imei, i.qty, i.cost, i.price, i.cost * i.qty, i.supplier, place(i.branchId)]),
    },
  ];
}
