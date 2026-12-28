// Stock and till on a real PostgreSQL: `DATABASE_URL=<empty throwaway DB after prisma db push> npm run test:pg`.
import test, { after } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { MDM_SESSION_COOKIE, signMdmJwt } from "../../src/lib/auth";
import { prisma } from "../../src/lib/prisma";
import { addBranch, addStock, bookInstallmentSale, closeShift, moveCash, moveStock, openShift, returnSale, sellForCash, shopState } from "../../src/lib/shop";
import { addStaff, setStaffDisabled } from "../../src/lib/staff";
import { authenticateMdmUser, type UserRole } from "../../src/lib/store";
import { GET as shopGet, POST as shopPost } from "../../src/app/api/shop/route";
import { POST as command } from "../../src/app/api/device/command/route";
import { PATCH as autoLock } from "../../src/app/api/dashboard/auto-lock/route";
import { GET as collections } from "../../src/app/api/dashboard/collections/route";

process.env.ENABLE_DEMO_FALLBACK = "false";
after(() => prisma.$disconnect());

let n = 0;
async function newStore() {
  const store = await prisma.store.create({ data: { name: `S${++n}`, ownerName: "O", phone: "+998900000000", isVerified: true } });
  const owner = await prisma.user.create({ data: { email: `owner${n}@t.uz`, passwordHash: "x", role: "STORE_ADMIN", storeId: store.id } });
  return { store, owner, main: { storeId: store.id, branchId: null } };
}
const goods = { model: "Chexol", imei: null, imei2: null, cost: 10_000, price: 25_000, qty: 5, supplier: null };
const phone = (imei: string) => ({ model: "Phone", imei, imei2: null, cost: 1_000_000, price: 1_500_000, qty: 1, supplier: "T" });
const sale = (itemId: string, qty = 1, price = 25_000) => ({ itemId, qty, price, method: "CASH" as const, seller: "Ali", canDiscount: false });
const settled = async (jobs: Promise<unknown>[]) => (await Promise.allSettled(jobs)).filter((r) => r.status === "fulfilled").length;

async function as(user: { id: string; email: string; role: UserRole; storeId: string | null }, handler: (r: NextRequest) => Promise<Response>, method = "GET", body?: unknown) {
  const token = await signMdmJwt({ userId: user.id, email: user.email, role: user.role, storeId: user.storeId });
  return handler(new NextRequest("http://localhost/x", { method, headers: { cookie: `${MDM_SESSION_COOKIE}=${token}` }, body: body ? JSON.stringify(body) : undefined }));
}

test("ten sellers and one phone: one sale, one till entry", async () => {
  const { main } = await newStore();
  await addStock(main, phone("356938035643809"));
  await assert.rejects(addStock(main, phone("356938035643809")), /omborda bor/);
  const { stock: [item] } = await shopState(main, true);
  await assert.rejects(sellForCash(main, sale(item.id, 1, 1_500_000)), /smenasi ochilmagan/);
  assert.equal(await settled([openShift(main, 100_000, "Ali"), openShift(main, 100_000, "Vali")]), 1);
  assert.equal(await settled(Array.from({ length: 10 }, () => sellForCash(main, sale(item.id, 1, 1_500_000)))), 1);
  const state = await shopState(main, true);
  assert.deepEqual([state.stock.length, state.sales.length, state.shift?.cash], [0, 1, 1_600_000]);

  // Returned once, even when pressed twice; then the same phone can be sold again.
  assert.equal(await settled([returnSale(main.storeId, state.sales[0].id, "O"), returnSale(main.storeId, state.sales[0].id, "O")]), 1);
  const back = await shopState(main, true);
  assert.deepEqual([back.stock[0].qty, back.shift?.cash, back.today.count], [1, 100_000, 0]);
  await sellForCash(main, sale(back.stock[0].id, 1, 1_500_000));
});

test("goods by quantity never go below zero, and the shift adds up", async () => {
  const { main, store } = await newStore();
  await openShift(main, 50_000, "Ali");
  await addStock(main, goods);
  const { stock: [item] } = await shopState(main, true);
  await assert.rejects(sellForCash(main, sale(item.id, 1, 20_000)), /arzon/);
  assert.equal(await settled(Array.from({ length: 4 }, () => sellForCash(main, sale(item.id, 2)))), 2);
  await sellForCash(main, { ...sale(item.id), method: "CARD" });
  await moveCash(main, -30_000, "Tushlik", "Ali");
  assert.deepEqual(await closeShift(main, 115_000, "Ali"), { expected: 120_000, counted: 115_000 });
  await assert.rejects(moveCash(main, 1, "x", "Ali"), /smenasi/);
  const state = await shopState(main, true);
  assert.deepEqual([state.stock.length, state.shift, state.closedShifts[0].expected], [0, null, 120_000]);
  assert.equal((await prisma.cashMove.aggregate({ _sum: { amount: true }, where: { storeId: store.id, method: "CARD" } }))._sum.amount, 25_000);
});

test("no payment slips into a shift while it is being closed", async () => {
  const { main, store } = await newStore();
  await openShift(main, 0, "Ali");
  await Promise.allSettled([...Array.from({ length: 8 }, () => moveCash(main, 1_000, "k", "Ali")), closeShift(main, 0, "Ali"), ...Array.from({ length: 8 }, () => moveCash(main, 1_000, "k", "Ali"))]);
  const shift = await prisma.shift.findFirstOrThrow({ where: { storeId: store.id }, include: { moves: true } });
  assert.equal(shift.expectedCash, shift.moves.reduce((sum, m) => sum + m.amount, 0));
});

test("an installment sale takes the phone from stock and the down payment into the till", async () => {
  const { main } = await newStore();
  await openShift(main, 0, "Ali");
  await addStock(main, phone("356938035643809"));
  await bookInstallmentSale(main, { deviceId: "d1", imei: "356938035643809", model: "Phone", debt: 1_400_000, downPayment: 300_000, seller: "Ali" });
  const state = await shopState(main, true);
  assert.deepEqual([state.stock.length, state.shift?.cash, state.sales[0].kind, state.sales[0].profit], [0, 300_000, "INSTALLMENT", 700_000]);
});

test("each role reaches only its part, and a dismissed one is out at once", async () => {
  const { store, owner, main } = await newStore();
  const other = await newStore();
  await openShift(main, 0, "O");
  await addStock(main, goods);
  const password = await addStaff(store.id, { name: "Sotuvchi", phone: "+998901000001", role: "STORE_SELLER", branchId: null });
  await addStaff(store.id, { name: "Undiruvchi", phone: "+998901000002", role: "STORE_COLLECTOR", branchId: null });
  const login = await authenticateMdmUser("90 100 00 01", password);
  assert.equal(login?.user.role, "STORE_SELLER");
  const seller = login!.user;
  const collector = await prisma.user.findUniqueOrThrow({ where: { email: "+998901000002" } });
  const post = (user: Parameters<typeof as>[0], body: unknown) => as(user, shopPost, "POST", body).then((r) => r.status);

  const seen = (await (await as(seller, shopGet)).json()) as { stock: { id: string; cost: number | null }[] };
  assert.equal(seen.stock[0].cost, null, "cost is the owner's");
  assert.equal(await post(seller, { action: "sell", itemId: seen.stock[0].id, qty: 1, price: 25_000, method: "CASH" }), 200);
  assert.equal(await post(seller, { action: "add-stock", model: "X", qty: 1, cost: 1, price: 1 }), 403);
  assert.equal((await as(seller, command, "POST", { deviceId: "x", command: "LOCK" })).status, 403);
  assert.equal((await as(seller, collections)).status, 403);
  assert.equal((await as(collector, collections)).status, 200);
  assert.equal((await as(collector, shopGet)).status, 403);
  for (const u of [seller, collector]) assert.equal((await as(u, autoLock, "PATCH", { days: 1 })).status, 403);
  assert.equal(await post(other.owner, { action: "sell", itemId: seen.stock[0].id, qty: 1, price: 25_000, method: "CASH" }), 409, "another store's goods");
  assert.equal(await post(owner, { action: "add-stock", model: "X", qty: 1.5, cost: 1, price: 1 }), 409);

  await setStaffDisabled(other.store.id, seller.id, true).then(() => assert.fail("another store's staff"), () => undefined);
  await setStaffDisabled(store.id, seller.id, true);
  assert.equal((await as(seller, shopGet)).status, 401, "the old session stops working");
  assert.equal(await authenticateMdmUser("+998901000001", password), null);
});

test("goods move between the store's own branches only, and each branch sells its own", async () => {
  const { main } = await newStore();
  const other = await newStore();
  for (const id of [main.storeId, other.main.storeId]) await addBranch(id, "Filial");
  const [mine, foreign] = await Promise.all([main.storeId, other.main.storeId].map((storeId) => prisma.branch.findFirstOrThrow({ where: { storeId } })));
  const branch = { storeId: main.storeId, branchId: mine.id };
  await openShift(main, 0, "Ali");
  await openShift(branch, 0, "Vali");
  await addStock(main, goods);
  const { stock: [item] } = await shopState(main, true);
  await assert.rejects(moveStock(main.storeId, item.id, foreign.id), /Filial topilmadi/);
  await moveStock(main.storeId, item.id, mine.id);
  await assert.rejects(sellForCash(main, sale(item.id)), /omborida yo'q/);
  await sellForCash(branch, sale(item.id));
  const [a, b] = [await shopState(main, true), await shopState(branch, true)];
  assert.deepEqual([a.stock.length, a.shift?.cash, b.stock[0].qty, b.shift?.cash], [0, 0, 4, 25_000]);
});
