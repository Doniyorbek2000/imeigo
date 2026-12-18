import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { normalizeImei } from "../src/lib/imei";
import { buyerInstallments } from "../src/lib/buyer";
import { enrollDevice, withDb, writeDemoDb } from "../src/lib/store";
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
