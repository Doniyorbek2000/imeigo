import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { buildValidImei } from "../src/lib/luhn";
import { lookupImei } from "../src/lib/imei-service";
import { checkZeroPiiByHash, hashImeiSha256 } from "../src/lib/zero-pii";
import { DELETE as syncDelete, POST as syncPost } from "../src/app/api/v1/registry/sync/route";

const KEY = "test-registry-key";
process.env.REGISTRY_SYNC_API_KEY = KEY;

function randomImei(): string {
  const serial = String(Math.floor(Math.random() * 1_000_000)).padStart(6, "0");
  return buildValidImei(`35891244${serial}`);
}

function syncRequest(body: unknown, key: string | null = KEY, method = "POST") {
  return new NextRequest("http://localhost/api/v1/registry/sync", {
    method,
    headers: { "content-type": "application/json", ...(key ? { "x-api-key": key } : {}) },
    body: JSON.stringify(body),
  });
}

test("registry sync rejects missing or wrong API key", async () => {
  const body = { imei: randomImei(), status: "INSTALLMENT", externalRef: "x", storeName: "S" };
  assert.equal((await syncPost(syncRequest(body, null))).status, 401);
  assert.equal((await syncPost(syncRequest(body, "wrong"))).status, 401);
});

test("registry sync validates IMEI and status", async () => {
  const bad = await syncPost(
    syncRequest({ imei: "123", status: "INSTALLMENT", externalRef: "x", storeName: "S" })
  );
  assert.equal(bad.status, 400);
  const badStatus = await syncPost(
    syncRequest({ imei: randomImei(), status: "CLEAN", externalRef: "x", storeName: "S" })
  );
  assert.equal(badStatus.status, 400);
});

test("MDM-enrolled phone shows as installment at once, then overdue when locked, then credit closed when paid off", async () => {
  const imei = randomImei();
  const base = { imei, externalRef: `dev-${imei}`, storeName: "Smart Gadgets", storePhone: "+998901234567" };

  assert.equal((await syncPost(syncRequest({ ...base, status: "INSTALLMENT" }))).status, 200);
  const onCredit = await lookupImei(imei);
  assert.equal(onCredit.verdict, "INSTALLMENT");
  assert.equal(onCredit.activeRecord?.sourceType, "MDM");
  assert.equal(onCredit.activeRecord?.storeName, "Smart Gadgets");
  assert.equal((await checkZeroPiiByHash(hashImeiSha256(imei))).riskCategory, "ACTIVE_INSTALLMENT");

  await syncPost(syncRequest({ ...base, status: "MDM_LOCKED" }));
  const locked = await lookupImei(imei);
  assert.equal(locked.verdict, "OVERDUE", "a payment lock is a credit problem, not theft");
  assert.equal(locked.activeRecord?.storeName, "Smart Gadgets", "buyer still sees whom to call");

  await syncPost(syncRequest({ ...base, status: "PAID_OFF" }));
  const paid = await lookupImei(imei);
  assert.equal(paid.verdict, "PAID_OFF", "closed credit is not shown as clean");
  assert.equal(paid.historyCount, 1, "status changes update one record, not add new ones");
  assert.equal(paid.paidOffHistoryCount, 1);
  assert.equal((await checkZeroPiiByHash(hashImeiSha256(imei))).riskCategory, "CLEAR");
});

test("device deleted in MDM disappears from the public check", async () => {
  const imei = randomImei();
  const base = { imei, externalRef: `dev-del-${imei}`, storeName: "Smart Gadgets" };
  await syncPost(syncRequest({ ...base, status: "INSTALLMENT" }));
  assert.equal((await lookupImei(imei)).verdict, "INSTALLMENT");

  assert.equal((await syncDelete(syncRequest({ externalRef: base.externalRef }, null, "DELETE"))).status, 401);
  const res = await syncDelete(syncRequest({ externalRef: base.externalRef }, KEY, "DELETE"));
  assert.equal(res.status, 200);
  assert.equal(((await res.json()) as { removed: boolean }).removed, true);

  const after = await lookupImei(imei);
  assert.equal(after.verdict, "NOT_FOUND");
  assert.equal(after.historyCount, 0, "withdrawn record is hidden, not shown as paid-off history");
  assert.equal((await checkZeroPiiByHash(hashImeiSha256(imei))).riskCategory, "CLEAR");

  const again = await syncDelete(syncRequest({ externalRef: base.externalRef }, KEY, "DELETE"));
  assert.equal(again.status, 200, "repeat delete is idempotent");
  assert.equal((await syncDelete(syncRequest({}, KEY, "DELETE"))).status, 400);
});
