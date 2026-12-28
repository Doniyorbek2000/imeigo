import test, { after } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import { addExpense, monthRange, monthReport, monthSheets, removeExpense } from "../../src/lib/finance";
import { dailyReport } from "../../src/lib/collections";
import { prisma } from "../../src/lib/prisma";
import { addStock, bookInstallmentSale, moveCash, openShift, returnSale, sellForCash, shopState } from "../../src/lib/shop";
import { toXlsx } from "../../src/lib/xlsx";

process.env.ENABLE_DEMO_FALLBACK = "false";
after(() => prisma.$disconnect());

const month = new Date(Date.now() + 5 * 3_600_000).toISOString().slice(0, 7);
const range = monthRange(month)!;

test("a month starts at midnight in Tashkent", () => {
  const r = monthRange("2026-12")!;
  assert.deepEqual([r.from.toISOString(), r.to.toISOString()], ["2026-11-30T19:00:00.000Z", "2026-12-31T19:00:00.000Z"]);
  for (const bad of ["2026-13", "", "2026", "2026-1"]) assert.equal(monthRange(bad), null);
});

test("profit, collected money and the workbook agree with what happened", async () => {
  const store = await prisma.store.create({ data: { name: "Fin", ownerName: "O", phone: "+998900000000", isVerified: true } });
  const main = { storeId: store.id, branchId: null };
  await openShift(main, 0, "Ali");
  const add = (model: string, imei: string | null, cost: number, price: number, qty: number) => addStock(main, { model, imei, imei2: null, cost, price, qty, supplier: null });
  await add("Chexol", null, 10_000, 25_000, 10);
  await add("Redmi", "356938035643809", 1_800_000, 2_300_000, 1);
  const item = async (model: string) => (await shopState(main, true)).stock.find((i) => i.model === model)!;
  const sell = async (qty: number) => sellForCash(main, { itemId: (await item("Chexol")).id, qty, price: 25_000, method: "CASH", seller: "Ali", canDiscount: false });
  await sell(4);
  await sell(1);
  const last = (await shopState(main, true)).sales[0];
  await returnSale(store.id, last.id, "O");

  const device = (id: string, over: object = {}) => prisma.device.create({
    data: { id: `${store.id}-${id}`, imei: `${store.id}-${id}`, serialNumber: "", model: "Redmi", enrollmentCode: `${store.id}-${id}`, customerName: '<Ali> & "Vali"', customerPhone: "+998901112233", totalDebt: 2_000_000, downPayment: 400_000, storeId: store.id, ...over },
  });
  const sold = await device("a", { paidAmount: 500_000 });
  await bookInstallmentSale(main, { deviceId: sold.id, imei: "356938035643809", model: "Redmi", debt: 2_000_000, downPayment: 400_000, seller: "Vali" });
  await device("b", { totalDebt: 900_000, downPayment: 100_000 }); // was never in stock
  await device("old", { createdAt: new Date(range.from.getTime() - 1), totalDebt: 1, downPayment: 0 });
  const paid = (amount: number, paidAt: Date) => prisma.paymentSchedule.create({ data: { deviceId: sold.id, dueDate: paidAt, amount, status: "PAID", paidAt, provider: "CLICK" } });
  await paid(500_000, new Date(range.from));
  await paid(777, new Date(range.from.getTime() - 1));

  await moveCash(main, -30_000, "Tushlik", "Ali", "OTHER");
  await moveCash(main, -50_000, "Egasiga", "Ali");
  await addExpense({ storeId: store.id, category: "RENT", amount: 200_000, note: "", author: "O", spentOn: new Date() });

  const r = await monthReport(store.id, range);
  // Revenue: 4 × 25 000 + 2 400 000. Cost: 4 × 10 000 + 1 800 000. The returned sale and the owner's 50 000 count nowhere.
  assert.deepEqual(r.profit, { revenue: 2_500_000, cost: 1_840_000, gross: 660_000, expenses: 230_000, net: 430_000 });
  assert.deepEqual(r.unknownCost, { count: 1, sum: 1_000_000 });
  assert.deepEqual(r.collected, { cashSales: 100_000, downPayments: 500_000, installments: 500_000, total: 1_100_000 });
  assert.deepEqual(r.now, { stockAtCost: 60_000, receivables: 1_500_000 + 900_000 + 1 });
  assert.deepEqual(r.sellers.map((s) => [s.name, s.profit]), [["Vali", 600_000], ["Ali", 60_000]]);
  assert.deepEqual((await dailyReport(store.id)).cashSales, { count: 1, sum: 100_000 });

  const [till, own] = [r.expenses.find((e) => e.isFromTill)!, r.expenses.find((e) => !e.isFromTill)!];
  await assert.rejects(removeExpense(store.id, till.id), /Kassadan/);
  await assert.rejects(removeExpense("another-store", own.id));
  const file = toXlsx(await monthSheets(store.id, range));
  if (process.env.XLSX_OUT) fs.writeFileSync(process.env.XLSX_OUT, file);
  await removeExpense(store.id, own.id);
  assert.equal((await monthReport(store.id, range)).profit.net, 630_000);
});
