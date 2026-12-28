import test, { after } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { MDM_SESSION_COOKIE, signMdmJwt } from "../../src/lib/auth";
import { monthRange, monthReport, removeExpense } from "../../src/lib/finance";
import { addLead, listCustomers, listLeads, updateLead } from "../../src/lib/leads";
import { tashkentDay } from "../../src/lib/payment-due";
import { prisma } from "../../src/lib/prisma";
import { addStock, openShift, returnSale, sellForCash, shopState } from "../../src/lib/shop";
import { setScheduleStatusManually, type UserRole } from "../../src/lib/store";
import { addSalaryEntry, currentDay, distanceM, endDay, lateMinutes, paySheet, removeSalaryEntry, setPayTerms, setShopPoint, setWorkRules, startDay } from "../../src/lib/team";
import { GET as teamGet, POST as teamPost } from "../../src/app/api/team/route";
import { GET as leadsGet } from "../../src/app/api/leads/route";
import { POST as leadForm } from "../../src/app/api/lead/[storeId]/route";

process.env.ENABLE_DEMO_FALLBACK = "false";
after(() => prisma.$disconnect());

let n = 0;
const month = tashkentDay(Date.now()).slice(0, 7);
async function newStore() {
  const store = await prisma.store.create({ data: { name: `Team${++n}`, ownerName: "O", phone: "+998900000000", isVerified: true } });
  // Two people with one name: money must follow the person, not the name.
  const person = (role: UserRole, i: number) => prisma.user.create({ data: { email: `+99877${String(n).padStart(4, "0")}${i}00`, passwordHash: "x", role, storeId: store.id, name: "Ali" } });
  const [seller, twin, collector] = [await person("STORE_SELLER", 1), await person("STORE_SELLER", 2), await person("STORE_COLLECTOR", 3)];
  return { store, seller, twin, collector, main: { storeId: store.id, branchId: null } };
}

test("work can be started only at the shop, once a day, and lateness is counted in Tashkent time", async () => {
  assert.equal(lateMinutes("09:00", Date.parse("2027-01-05T04:17:30Z")), 17);
  assert.equal(lateMinutes("09:00", Date.parse("2027-01-05T03:59:59Z")), 0);
  assert.equal(lateMinutes(null, Date.now()), 0);
  const shop = { latitude: 41.0, longitude: 71.0, accuracy: 10 };
  const at = (north: number, accuracy = 10) => ({ latitude: 41 + north / 111_195, longitude: 71, accuracy });
  assert.ok(Math.abs(distanceM(shop, at(1000)) - 1000) < 2);

  const { store, seller } = await newStore();
  const w = { storeId: store.id, userId: seller.id, branchId: null };
  await setWorkRules(store.id, { workStart: "09:00", lateFine: 20_000 });
  await setShopPoint(store.id, null, shop);
  const now = Date.parse(`${month}-05T04:30:00Z`);
  await assert.rejects(startDay(w, null, now), /ruxsat/);
  await assert.rejects(startDay(w, at(1000), now), /1000 metr/);
  await assert.rejects(startDay(w, at(0, 5000), now), /aniq emas/);
  await assert.rejects(endDay(w, at(0), now), /yozilmagan/);
  const starts = await Promise.allSettled([startDay(w, at(100), now), startDay(w, at(100), now)]);
  assert.equal(starts.filter((r) => r.status === "fulfilled").length, 1);
  await endDay(w, at(0), now + 15 * 3_600_000); // 00:30 the next day
  const [row] = await paySheet(store.id, month, seller.id);
  assert.deepEqual([row.daysWorked, row.hours, row.lateDays, row.fines], [1, 15, 1, 20_000]);
  assert.equal(await currentDay(seller.id, now + 40 * 3_600_000), null);
});

test("pay follows the person: days, own sales, payments taken, bonus, fine and payouts", async () => {
  const { store, seller, twin, collector, main } = await newStore();
  await openShift(main, 500_000, "O");
  await addStock(main, { model: "Chexol", imei: null, imei2: null, cost: 10_000, price: 25_000, qty: 50, supplier: null });
  const itemId = (await shopState(main, true)).stock[0].id;
  const sell = (sellerId: string, qty: number) => sellForCash(main, { itemId, qty, price: 25_000, method: "CASH", seller: "Ali", sellerId, canDiscount: false });
  await sell(seller.id, 10);
  await sell(twin.id, 2);
  await sell(seller.id, 4);
  await returnSale(store.id, (await shopState(main, true)).sales[0].id, "O");
  const device = await prisma.device.create({ data: { imei: `t${store.id}`, serialNumber: "", model: "Redmi", enrollmentCode: `t${store.id}`, customerName: "M", customerPhone: "+998901112233", totalDebt: 600_000, storeId: store.id } });
  const due = await prisma.paymentSchedule.create({ data: { deviceId: device.id, dueDate: new Date(), amount: 300_000 } });
  const pay = (status: "PAID" | "PENDING", takenById: string) => setScheduleStatusManually({ deviceId: device.id, scheduleId: due.id, status, takenById });
  await pay("PAID", collector.id);
  await pay("PAID", twin.id); // pressed again by somebody else: still the collector's

  await setPayTerms(store.id, seller.id, { monthPay: 2_000_000, dayPay: 50_000, bonusBps: 150 });
  await setPayTerms(store.id, collector.id, { monthPay: 0, dayPay: 0, bonusBps: 500 });
  await startDay({ ...main, userId: seller.id }, null);
  const entry = (kind: string, amount: number, till: { branchId: null } | null = null, userId = seller.id) =>
    addSalaryEntry({ storeId: store.id, userId, month, kind, amount, note: "", author: "O" }, till);
  await entry("BONUS", 100_000);
  await entry("FINE", 30_000);
  await entry("PAYOUT", 400_000, { branchId: null });
  await entry("PAYOUT", 200_000);

  const rows = new Map((await paySheet(store.id, month)).map((r) => [r.userId, r]));
  const s = rows.get(seller.id)!;
  // 2 000 000 + 50 000 + 1.5% of 250 000 + 100 000 − 30 000
  assert.deepEqual([s.sold, s.base, s.share, s.earned, s.paid, s.left], [250_000, 2_050_000, 3_750, 2_123_750, 600_000, 1_523_750]);
  assert.equal(rows.get(twin.id)!.sold, 50_000);
  assert.deepEqual([rows.get(collector.id)!.collected, rows.get(collector.id)!.share], [300_000, 15_000]);

  assert.equal((await shopState(main, true)).shift?.cash, 500_000 + 300_000 - 400_000);
  const spent = async () => (await monthReport(store.id, monthRange(month)!)).profit.expenses;
  assert.equal(await spent(), 600_000);
  const [own, fromTill] = s.entries.filter((e) => e.kind === "PAYOUT");
  const expense = await prisma.expense.findFirstOrThrow({ where: { storeId: store.id, isFromTill: false } });
  await assert.rejects(removeExpense(store.id, expense.id), /Jamoa/);
  await assert.rejects(removeSalaryEntry(store.id, fromTill.id), /Kassadan/);
  await assert.rejects(removeSalaryEntry("other", own.id));
  await removeSalaryEntry(store.id, own.id);
  assert.equal(await spent(), 400_000);
  await assert.rejects(entry("PAYOUT", 1, null, (await newStore()).seller.id), /topilmadi/);
});

test("staff see only their own pay and cannot change it", async () => {
  const { store, seller, collector } = await newStore();
  const as = async (user: typeof seller, handler: (r: NextRequest) => Promise<Response>, body?: unknown) => {
    const token = await signMdmJwt({ userId: user.id, email: user.email, role: user.role, storeId: store.id });
    return handler(new NextRequest("http://localhost/x", { method: body ? "POST" : "GET", headers: { cookie: `${MDM_SESSION_COOKIE}=${token}` }, body: body ? JSON.stringify(body) : undefined }));
  };
  const seen = (await (await as(seller, teamGet)).json()) as { rows: { userId: string }[] };
  assert.deepEqual(seen.rows.map((r) => r.userId), [seller.id]);
  for (const action of ["terms", "entry", "rules", "place", "remove-entry"]) assert.equal((await as(seller, teamPost, { action, userId: seller.id, monthPay: 9 })).status, 403, action);
  assert.equal((await as(seller, teamPost, { action: "start" })).status, 200);
  assert.equal((await as(collector, leadsGet)).status, 403);
  assert.equal((await as(seller, leadsGet)).status, 200);
});

test("the public form makes one open lead a number, only for verified stores and with consent", async () => {
  const { store } = await newStore();
  const post = (body: object, ip: string, storeId = store.id) =>
    leadForm(new NextRequest("http://localhost/x", { method: "POST", headers: { "x-real-ip": ip }, body: JSON.stringify(body) }), { params: Promise.resolve({ storeId }) }).then((r) => r.status);
  const ok = { name: "Vali", phone: "90 123 45 67", note: "iPhone", consent: true };
  assert.equal(await post({ ...ok, consent: undefined }, "1.1.1.1"), 400);
  assert.equal(await post({ ...ok, phone: "12" }, "1.1.1.1"), 400);
  assert.equal(await post(ok, "1.1.1.1"), 201);
  assert.equal(await post({ ...ok, note: "Redmi" }, "1.1.1.1"), 201);
  assert.equal(await post(ok, "1.1.1.1", "nope"), 404);
  assert.equal(await post(ok, "1.1.1.1"), 429);
  let leads = await listLeads(store.id);
  assert.deepEqual([leads.length, leads[0].note], [1, "Redmi\niPhone"]);
  await assert.rejects(updateLead("other", leads[0].id, { stage: "WON", author: "x" }));
  await updateLead(store.id, leads[0].id, { stage: "LOST", author: "x" });
  assert.equal(await addLead({ storeId: store.id, name: "Vali", phone: "+998901234567", source: "CALL", note: "" }), true);
  leads = await listLeads(store.id);
  assert.deepEqual(leads.map((l) => l.stage).sort(), ["LOST", "NEW"]);
  await prisma.store.update({ where: { id: store.id }, data: { isVerified: false } });
  assert.equal(await post(ok, "2.2.2.2"), 404);
});

test("customers are grouped by number: late beats active beats paid off", async () => {
  const { store } = await newStore();
  const add = async (phone: string, status: "ACTIVE" | "PAID_OFF", dueDays?: number) => {
    const d = await prisma.device.create({ data: { imei: `${store.id}${++n}`, serialNumber: "", model: "R", enrollmentCode: `${store.id}${n}`, customerName: "C", customerPhone: phone, totalDebt: 100, status, storeId: store.id } });
    if (dueDays) await prisma.paymentSchedule.create({ data: { deviceId: d.id, dueDate: new Date(Date.now() + dueDays * 86_400_000), amount: 100 } });
  };
  await add("+1", "PAID_OFF");
  await add("+2", "PAID_OFF");
  await add("+2", "ACTIVE", 5);
  await add("+3", "ACTIVE", -5);
  const groups = new Map((await listCustomers(store.id)).map((c) => [c.phone, [c.segment, c.models.length]]));
  assert.deepEqual([groups.get("+1"), groups.get("+2"), groups.get("+3")], [["GOOD", 1], ["ACTIVE", 2], ["LATE", 1]]);
});
