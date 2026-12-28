import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { normalizeImei } from "../src/lib/imei";
import { buyerInstallments, phoneInstallment } from "../src/lib/buyer";
import { enrollDevice, findDeviceById, issueCommand, markPaymentPaid, transitionGatewayTx, withDb, writeDemoDb } from "../src/lib/store";
import { setStoreGateway } from "../src/lib/store-gateway";
import { POST as storePayme } from "../src/app/api/webhooks/payme/[storeId]/route";

function randomImei(): string {
  const first14 = `35693805${String(Math.floor(Math.random() * 1_000_000)).padStart(6, "0")}`;
  for (let d = 0; d <= 9; d++) if (normalizeImei(first14 + d)) return first14 + d;
  throw new Error("unreachable");
}

async function enrollWithPlan(storeId: string, phone: string) {
  const device = await enrollDevice({
    imei: randomImei(), serialNumber: "SN-BUY", model: "Buyer Phone", platform: "ANDROID",
    customerName: "Xaridor", customerPhone: phone, totalDebt: 500_000, storeId,
  });
  assert.ok(device && device !== "NO_CREDITS");
  await withDb(
    async () => {
      throw new Error("tests expect the demo DB");
    },
    (db) => {
      const entry = (n: number, days: number, amount: number) => ({
        id: `sch-buy-${device.id}-${n}`, deviceId: device.id, dueDate: new Date(Date.now() + days * 86_400_000).toISOString(),
        amount, status: "PENDING" as const, paidAt: null, provider: null, transactionId: null,
      });
      db.paymentSchedules.push(entry(1, -2, 300_000), entry(2, 28, 300_000));
      writeDemoDb(db);
    }
  );
  return device;
}

const paymeCall = (storeId: string, key: string, method: string, params: Record<string, unknown>) =>
  storePayme(
    new NextRequest(`http://localhost/api/webhooks/payme/${storeId}`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Basic ${Buffer.from(`Paycom:${key}`).toString("base64")}` },
      body: JSON.stringify({ id: 1, method, params }),
    }),
    { params: Promise.resolve({ storeId }) }
  ).then((r) => r.json());

test("a buyer sees only their own debts, the overdue entry next, and the store's own pay links", async () => {
  const phone = "+998907770011";
  const device = await enrollWithPlan("store-001", phone);
  await enrollWithPlan("store-001", "+998907770022");

  let [mine, ...rest] = await buyerInstallments(phone);
  assert.equal(rest.length, 0, "another buyer's phone is never listed");
  assert.equal(mine.id, device.id);
  assert.equal(mine.remaining, 500_000);
  assert.deepEqual(mine.next && { amount: mine.next.amount, overdue: mine.next.overdue }, { amount: 300_000, overdue: true });
  assert.deepEqual(mine.pay, { payme: null, click: null }, "no links until the store sets up a merchant");

  assert.deepEqual(await setStoreGateway("store-001", { paymeMerchantId: "not-hex" }), { ok: false, field: "paymeMerchantId" });
  await setStoreGateway("store-001", { paymeMerchantId: "a".repeat(24), paymeKey: "store-key-001" });
  [mine] = await buyerInstallments(phone);
  const decoded = Buffer.from(mine.pay.payme!.replace("https://checkout.paycom.uz/", ""), "base64").toString();
  assert.match(decoded, new RegExp(`^m=a{24};ac\\.imei=${device.imei};a=30000000;`), "pays the next sum, in tiyin, to the store's merchant");
  assert.equal(mine.pay.click, null);
});

test("the buyer and the phone itself see the price, the down payment and the day each sum was paid", async () => {
  const phone = "+998907770099";
  const device = await enrollWithPlan("store-001", phone);
  await withDb(gone, (db) => {
    db.devices = db.devices.map((d) => (d.id === device.id ? { ...d, downPayment: 150_000 } : d));
    writeDemoDb(db);
  });
  await markPaymentPaid({ transactionId: `terms-${device.id}`, deviceId: device.id, amount: 100_000, provider: "MANUAL" });

  const [mine] = await buyerInstallments(phone);
  assert.deepEqual([mine.price, mine.downPayment, mine.paidAmount, mine.remaining], [650_000, 150_000, 100_000, 400_000]);
  assert.equal(mine.soldAt, device.createdAt);
  const paid = mine.schedule.filter((s) => s.status === "PAID");
  assert.deepEqual(paid.map((s) => s.amount), [100_000], "a part payment is its own paid row");
  assert.ok(paid[0].paidAt);
  assert.ok(mine.schedule.filter((s) => s.status !== "PAID").every((s) => s.paidAt === null));

  const { GET } = await import("../src/app/api/device/status/route");
  const body = await (await GET(new NextRequest(`http://localhost/api/device/status?code=${device.enrollmentCode}`))).json();
  const stored = await findDeviceById(device.id);
  assert.ok(stored);
  assert.deepEqual(body.installment, await phoneInstallment(stored));
  assert.deepEqual(body.installment.schedule, mine.schedule);
  assert.ok(!JSON.stringify(body.installment).includes(phone), "the buyer's number stays on the server");
});

test("a store's Payme endpoint takes its own key and only its own devices", async () => {
  const own = await enrollWithPlan("store-001", "+998907770033");
  const other = await enrollWithPlan("store-002", "+998907770044");
  await setStoreGateway("store-001", { paymeMerchantId: "b".repeat(24), paymeKey: "store-key-001" });
  const check = (imei: string, key = "store-key-001") =>
    paymeCall("store-001", key, "CheckPerformTransaction", { amount: 30_000_000, account: { imei } });

  assert.deepEqual((await check(own.imei)).result, { allow: true });
  assert.equal((await check(own.imei, "wrong-key")).error.code, -32504, "another key is refused");
  assert.equal((await check(other.imei)).error.code, -31050, "another store's device is not payable here");
  assert.equal((await paymeCall("store-002", "store-key-001", "CheckPerformTransaction", { amount: 100, account: { imei: other.imei } })).error.code, -32504, "a store without keys refuses everything");
});

const gone = async () => {
  throw new Error("tests expect the demo DB");
};

test("the debt paid meanwhile elsewhere: Payme is refused, stays cancellable and nothing is overpaid", async () => {
  const key = "store-key-001";
  await setStoreGateway("store-001", { paymeMerchantId: "b".repeat(24), paymeKey: key });
  const device = await enrollWithPlan("store-001", "+998907770055");
  const id = `over-${device.id}`;
  await paymeCall("store-001", key, "CreateTransaction", { id, time: Date.now(), amount: 30_000_000, account: { imei: device.imei } });
  await markPaymentPaid({ transactionId: `CLICK:${id}`, deviceId: device.id, amount: 300_000, provider: "CLICK" });

  assert.equal((await paymeCall("store-001", key, "PerformTransaction", { id })).error.code, -31008);
  assert.equal((await findDeviceById(device.id))?.paidAmount, 300_000);
  assert.equal((await paymeCall("store-001", key, "CancelTransaction", { id, reason: 5 })).result.state, -1);
});

test("a Perform that died before booking is recovered by the next one, and unlocks once", async () => {
  const key = "store-key-001";
  const device = await enrollWithPlan("store-001", "+998907770066");
  await issueCommand({ deviceId: device.id, command: "LOCK", issuedBy: "test" });
  const id = `crash-${device.id}`;
  await paymeCall("store-001", key, "CreateTransaction", { id, time: Date.now(), amount: 30_000_000, account: { imei: device.imei } });
  await transitionGatewayTx(`PAYME:${id}`, 1, { state: 2, performTime: new Date().toISOString() });

  for (let i = 0; i < 2; i++) assert.equal((await paymeCall("store-001", key, "PerformTransaction", { id })).result.state, 2);
  assert.equal((await findDeviceById(device.id))?.paidAmount, 300_000);
  const unlocks = await withDb(gone, (db) => db.commandLogs.filter((c) => c.deviceId === device.id && c.command === "UNLOCK").length);
  assert.equal(unlocks, 1);
});

test("Create repeated after 12 hours cancels the transaction; the statement uses Payme's own time", async () => {
  const key = "store-key-001";
  const device = await enrollWithPlan("store-001", "+998907770077");
  const id = `old-${device.id}`;
  const time = Date.now() - 5 * 60_000;
  const params = { id, time, amount: 30_000_000, account: { imei: device.imei } };
  await paymeCall("store-001", key, "CreateTransaction", params);
  const listed = (await paymeCall("store-001", key, "GetStatement", { from: time, to: time })).result.transactions;
  assert.deepEqual(listed.map((t: { id: string; time: number }) => [t.id, t.time]), [[id, time]]);

  await withDb(gone, (db) => {
    db.gatewayTransactions = db.gatewayTransactions!.map((t) => (t.id === `PAYME:${id}` ? { ...t, createTime: new Date(Date.now() - 13 * 3_600_000).toISOString() } : t));
    writeDemoDb(db);
  });
  assert.equal((await paymeCall("store-001", key, "CreateTransaction", params)).error.code, -31008);
  const check = (await paymeCall("store-001", key, "CheckTransaction", { id })).result;
  assert.deepEqual([check.state, check.reason], [-1, 4]);
});

test("a debt with no open entry still gets a link for all of it", async () => {
  const phone = "+998907770088";
  const device = await enrollDevice({ imei: randomImei(), serialNumber: "SN-NP", model: "No plan", platform: "ANDROID", customerName: "X", customerPhone: phone, totalDebt: 70_000, storeId: "store-001" });
  assert.ok(device && device !== "NO_CREDITS");
  await withDb(gone, (db) => {
    db.paymentSchedules = db.paymentSchedules.filter((s) => s.deviceId !== device.id);
    writeDemoDb(db);
  });
  const [mine] = await buyerInstallments(phone);
  assert.match(Buffer.from(mine.pay.payme!.replace("https://checkout.paycom.uz/", ""), "base64").toString(), /;a=7000000;/);
});
