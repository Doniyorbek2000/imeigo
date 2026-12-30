// What a phone costs on its way out of the stock: `DATABASE_URL=<empty throwaway DB after prisma db push> npm run test:pg`.
import test, { after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { NextRequest } from "next/server";
import { MDM_SESSION_COOKIE, signMdmJwt } from "../../src/lib/auth";
import { prisma } from "../../src/lib/prisma";
import { retryRefunds } from "../../src/lib/imego";
import { openShift, returnSale, sellForCash, shopState } from "../../src/lib/shop";
import { GET as shopGet, POST as shopPost } from "../../src/app/api/shop/route";
import { POST as installment } from "../../src/app/api/dashboard/route";

process.env.ENABLE_DEMO_FALLBACK = "false";
process.env.MDM_BOT_SECRET = "pg-test-secret";

/** Stands in for the IMEGO web app: one wallet, charged and refunded by ref. */
const web = { balance: 0, paid: new Map<string, number>(), isDown: false, isSlow: false, calls: [] as Record<string, unknown>[] };
let late = () => {};
const server = createServer((req, res) => {
  let raw = "";
  req.on("data", (d) => (raw += d));
  req.on("end", () => {
    const body = JSON.parse(raw) as Record<string, string>;
    web.calls.push(body);
    const send = (status: number, data: object) => res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(data));
    const refund = () => {
      const paid = web.paid.get(body.ref) ?? 0;
      web.paid.delete(body.ref);
      web.balance += paid;
      return paid;
    };
    if (web.isDown || req.headers["x-bot-secret"] !== "pg-test-secret") return send(500, {});
    if (body.action === "wallet") return send(200, { price: 2000, balance: web.balance });
    if (body.action === "check") return send(200, { phones: [{ imei: body.imeis[0], model: "Samsung A15", flag: "STOLEN" }] });
    if (body.action === "refund") return send(200, { refunded: refund() });
    if (body.action === "release") {
      if (body.code && body.code !== "1234") return send(409, { error: "INVALID_CODE" });
      return send(200, body.code ? { isFree: true, refunded: refund() } : { isFree: false, refunded: 0 });
    }
    if (body.action === "handover-confirm" && body.code !== "1234") return send(409, { error: "INVALID_CODE" });
    if (web.balance < 2000) return send(409, { error: "INSUFFICIENT_FUNDS", price: 2000, balance: web.balance });
    if (web.isSlow) {
      // The answer is lost, the refund finds nothing yet, and only then does the charge go through.
      late = () => {
        web.balance -= 2000;
        web.paid.set(body.ref, 2000);
      };
      return send(500, {});
    }
    web.balance -= 2000;
    web.paid.set(body.ref, 2000);
    return send(200, { charged: 2000, buyer: "B*** K***, +998 ** *** ** 67" });
  });
});
server.listen(0, "127.0.0.1");
beforeEach(async () => {
  if (!server.listening) await new Promise((resolve) => server.once("listening", resolve));
  process.env.WEB_INTERNAL_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  Object.assign(web, { balance: 10_000, paid: new Map(), isDown: false, isSlow: false, calls: [] });
  await prisma.pendingRefund.deleteMany();
});
after(async () => {
  server.closeAllConnections();
  server.close();
  await prisma.$disconnect();
});

const [A, B, C] = ["356938035643809", "490154203237518", "352099001761481"];
let n = 0;
async function newStore({ isLinked = true } = {}) {
  const store = await prisma.store.create({ data: { name: `F${++n}`, ownerName: "O", phone: "+998900000000", isVerified: true, licenseCredits: 5 } });
  const owner = await prisma.user.create({ data: { email: `fee${n}@t.uz`, passwordHash: "x", role: "STORE_ADMIN", storeId: store.id, webUserId: isLinked ? `web${n}` : null } });
  const main = { storeId: store.id, branchId: null };
  await openShift(main, 0, "O");
  const token = await signMdmJwt({ userId: owner.id, email: owner.email, role: "STORE_ADMIN", storeId: store.id });
  const call = async (handler: (r: NextRequest) => Promise<Response>, body?: object) => {
    const init = { method: body ? "POST" : "GET", headers: { cookie: `${MDM_SESSION_COOKIE}=${token}` }, body: body && JSON.stringify(body) };
    const res = await handler(new NextRequest("http://localhost/x", init));
    return { status: res.status, data: (await res.json()) as Record<string, any> }; // eslint-disable-line @typescript-eslint/no-explicit-any
  };
  const post = (body: object) => call(shopPost, body);
  const scan = (...imeis: string[]) => post({ action: "add-phones", phones: imeis.map((imei) => ({ imei, model: "Phone" })), cost: 1, price: 100 });
  const itemOf = async (imei: string) => (await shopState(main, true)).stock.find((i) => i.imei === imei)!;
  return { main, post, call, scan, itemOf };
}
const sell = (itemId: string, extra = {}) => ({ action: "sell", itemId, qty: 1, price: 100, method: "CASH", ...extra });

test("scanned phones come in free, a repeated one is refused without stopping the others", async () => {
  const { main, post, scan } = await newStore();
  assert.deepEqual((await scan(A, B)).data, { ok: true, added: 2, failed: [] });
  assert.deepEqual((await scan(B, C)).data, { ok: true, added: 1, failed: [{ imei: B, error: "Bu IMEI omborda bor" }] });
  assert.equal((await scan("123")).status, 409);
  assert.equal((await shopState(main, true)).stock.length, 3);
  assert.equal(web.balance, 10_000);
  assert.deepEqual((await post({ action: "check-imeis", imeis: [A] })).data, { ok: true, isChecked: true, isInStock: true, model: "Samsung A15", flag: "STOLEN" });
  web.isDown = true;
  assert.deepEqual((await post({ action: "check-imeis", imeis: ["111111111111119"] })).data, { ok: true, isChecked: false, isInStock: false, model: "", flag: null });
});

test("the second IMEI of a phone in stock cannot be entered as another phone", async () => {
  const { post, scan } = await newStore();
  await post({ action: "add-phones", phones: [{ imei: A, imei2: B, model: "Dual" }], cost: 1, price: 100 });
  assert.equal((await scan(B)).data.failed.length, 1);
});

test("ten sellers and one phone: one sale and one fee, given back on return", async () => {
  const { main, scan, itemOf, post } = await newStore();
  await scan(A);
  const { id } = await itemOf(A);
  const sale = { itemId: id, qty: 1, price: 100, method: "CASH" as const, seller: "S", canDiscount: true };
  const done = await Promise.allSettled(Array.from({ length: 10 }, () => sellForCash(main, sale)));
  assert.equal(done.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(web.balance, 8000);
  const [sold] = (await shopState(main, true)).sales;
  await Promise.allSettled([returnSale(main.storeId, sold.id, "O"), returnSale(main.storeId, sold.id, "O")]);
  assert.equal(web.balance, 10_000);
  assert.equal((await post(sell(id))).status, 200, "sold again, paid again");
  assert.equal(web.balance, 8000);
});

test("without money or connection nothing leaves the stock and the till", async () => {
  const { main, scan, itemOf, post } = await newStore();
  await scan(A);
  const { id } = await itemOf(A);
  web.balance = 1000;
  const poor = await post(sell(id));
  assert.equal(poor.status, 409);
  assert.match(poor.data.error, /pul yetarli emas.*2.000 so'm/);
  assert.equal((await post({ action: "remove-stock", itemId: id })).status, 409);
  web.isDown = true;
  assert.match((await post(sell(id))).data.error, /aloqa yo'q/);
  const state = await shopState(main, true);
  assert.deepEqual([state.stock.length, state.sales.length, state.shift?.cash, web.balance], [1, 0, 0, 1000]);
});

test("removing a phone is paid, accessories are free", async () => {
  const { main, scan, itemOf, post } = await newStore();
  await scan(A);
  await post({ action: "add-stock", model: "Chexol", qty: 2, cost: 1, price: 100 });
  const goods = (await shopState(main, true)).stock.find((i) => !i.imei)!;
  assert.equal((await post(sell(goods.id))).status, 200);
  assert.equal(web.balance, 10_000);
  assert.equal((await post({ action: "remove-stock", itemId: (await itemOf(A)).id })).status, 200);
  assert.equal(web.balance, 8000);
});

test("a phone sold and brought back can be taken out of the stock; its sale stays in the history", async () => {
  const { main, scan, itemOf, post } = await newStore();
  await scan(A);
  const { id } = await itemOf(A);
  await post(sell(id));
  await returnSale(main.storeId, (await shopState(main, true)).sales[0].id, "O");
  assert.equal((await post({ action: "remove-stock", itemId: id })).status, 200);
  assert.equal(web.balance, 8000);
  const state = await shopState(main, true);
  assert.deepEqual([state.stock.length, state.sales.length], [0, 1]);
  assert.equal((await post({ action: "remove-stock", itemId: id })).status, 409, "already gone");
  assert.equal(web.balance, 8000);
  assert.equal((await scan(A)).data.added, 1, "the same phone can come in again");
});

test("a refund IMEGO did not hear is repeated until it is given back, once", async () => {
  const { main, scan, itemOf, post } = await newStore();
  const soon = () => Date.now() + 120_000;
  await scan(A);
  const { id } = await itemOf(A);
  await post(sell(id));
  web.isDown = true;
  await returnSale(main.storeId, (await shopState(main, true)).sales[0].id, "O");
  await assert.rejects(retryRefunds(soon()));
  assert.equal(await prisma.pendingRefund.count(), 1, "kept while IMEGO is down");
  web.isDown = false;
  await retryRefunds();
  assert.equal(web.balance, 8000, "a fresh one waits its minute");
  await retryRefunds(soon());
  await retryRefunds(soon());
  assert.equal(web.balance, 10_000);
  assert.equal(await prisma.pendingRefund.count(), 0);

  web.isSlow = true;
  assert.equal((await post(sell(id))).status, 409);
  late();
  assert.equal(web.balance, 8000);
  await retryRefunds(soon());
  assert.equal(web.balance, 10_000, "charged after the refund had passed");
});

test("a phone registered to its buyer: one fee, no IMEI shown, and it comes back with their code", async () => {
  const { main, scan, itemOf, post } = await newStore();
  await scan(A);
  const { id } = await itemOf(A);
  const buyer = { buyerPhone: "+998901234567", buyerName: "Bobur Karimov" };
  assert.equal((await post(sell(id, buyer))).status, 409, "the code is required");
  assert.equal((await post(sell(id, { ...buyer, code: "9999" }))).status, 409);
  assert.equal(web.balance, 10_000);
  assert.equal((await post(sell(id, { ...buyer, code: "1234" }))).status, 200);
  assert.equal(web.balance, 8000);
  const [sold] = (await shopState(main, true)).sales;
  assert.equal(sold.imei, null);
  assert.ok(sold.buyer && !JSON.stringify(sold).includes("Karimov"));

  assert.equal((await post({ action: "return", saleId: sold.id, code: "9999" })).status, 409);
  assert.equal((await shopState(main, true)).sales[0].isReturned, false);
  assert.deepEqual((await post({ action: "return", saleId: sold.id, code: "1234" })).data, { ok: true, isFree: true });
  assert.equal(web.balance, 10_000);

  await post(sell(id, { ...buyer, code: "1234" }));
  const again = (await shopState(main, true)).sales[0];
  assert.deepEqual((await post({ action: "return", saleId: again.id })).data, { ok: true, isFree: false });
  assert.equal(web.balance, 8000, "the phone stayed with the buyer, so did the fee");
});

test("an installment sale pays only for a phone from the stock, and a refused one costs nothing", async () => {
  const { main, scan, call } = await newStore();
  await scan(A);
  const day = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
  const form = (imei: string) => ({ imei, model: "Phone", customerName: "B K", customerPhone: "+998901234567", totalDebt: 1000, months: 2, firstDue: day, serialNumber: "" });
  web.balance = 0;
  assert.equal((await call(installment, form(A))).status, 409);
  assert.equal(await prisma.device.count({ where: { storeId: main.storeId } }), 0);
  web.balance = 10_000;
  await prisma.store.update({ where: { id: main.storeId }, data: { licenseCredits: 0 } });
  assert.equal((await call(installment, form(A))).status, 403);
  assert.equal(web.balance, 10_000, "given back");
  await prisma.store.update({ where: { id: main.storeId }, data: { licenseCredits: 5 } });
  assert.equal((await call(installment, form(A))).status, 201);
  assert.equal(web.balance, 8000);
  assert.equal((await shopState(main, true)).stock.length, 0);
  assert.equal((await call(installment, form(B))).status, 201);
  assert.equal(web.balance, 8000, "not from the stock");
});

test("a store without an IMEGO account is not charged; the page tells the fee and shows the balance to the owner", async () => {
  const alone = await newStore({ isLinked: false });
  await alone.scan(A);
  assert.equal((await alone.post(sell((await alone.itemOf(A)).id))).status, 200);
  assert.equal(web.balance, 10_000);
  assert.deepEqual([(await alone.call(shopGet)).data.fee, (await alone.call(shopGet)).data.hasImego], [0, false]);
  const linked = await newStore();
  const { data } = await linked.call(shopGet);
  assert.deepEqual([data.fee, data.balance, data.hasImego], [2000, 10_000, true]);
});
