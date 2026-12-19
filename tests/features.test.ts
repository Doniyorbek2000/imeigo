import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { buildValidImei, parseOptionalImei2, parseOptionalSerial } from "../src/lib/luhn";
import { allow, clientIp } from "../src/lib/rate-limit";
import { lookupImei, lookupSerial } from "../src/lib/imei-service";
import { createImeiReport, registerPartnerAccount, setPartnerVerification, withDb } from "../src/lib/store";
import { createDispute, listOpenDisputes, resolveDispute } from "../src/lib/disputes";
import { deleteOwnRecord, getStoreAlerts } from "../src/lib/partner-alerts";
import { extractImei, extractImeis, extractImeisFromText } from "../src/components/BarcodeScanButton";
import { POST as syncPost } from "../src/app/api/v1/registry/sync/route";

process.env.REGISTRY_SYNC_API_KEY = "test-registry-key";

// 12 random digits: the demo DB persists across runs, so a 6-digit serial collided with old records.
function randomImei(): string {
  const digits = Array.from({ length: 12 }, () => Math.floor(Math.random() * 10)).join("");
  return buildValidImei(`35${digits}`);
}

async function newStore() {
  const { data } = await registerPartnerAccount({
    email: `store-${Date.now()}-${Math.random()}@test.uz`,
    password: "secret12",
    name: "Owner",
    storeName: "Test Nasiya",
    city: "Toshkent",
    address: "",
    phone: "+998901112233",
    taxId: "123456789",
  });
  assert.ok(!("error" in data) && data.partnerStore);
  return data.partnerStore;
}

async function addRecord(storeId: string, imei: string, imei2: string | null, moderation: "APPROVED" | "PENDING") {
  const { data } = await createImeiReport({
    imei,
    imei2,
    tac: imei.slice(0, 8),
    brand: "Samsung",
    model: "A55",
    status: "INSTALLMENT",
    moderationStatus: moderation,
    sourceType: "PARTNER",
    storeName: "Test Nasiya",
    contactInfo: "+998901112233",
    description: null,
    proofUrl: null,
    contractNumber: "NS-1",
    partnerStoreId: storeId,
  });
  return data;
}

test("rate limit allows up to the limit inside the window, then blocks, then recovers", () => {
  const key = `k-${Math.random()}`;
  for (let i = 0; i < 3; i++) assert.equal(allow(key, 3, 1000, 10_000 + i), true);
  assert.equal(allow(key, 3, 1000, 10_500), false);
  assert.equal(allow(key, 3, 1000, 11_100), true, "oldest hit left the window");
});

test("a flood of new keys does not reset a live limit", () => {
  const now = 1_000_000_000;
  const victim = `otp-${Math.random()}`;
  for (let i = 0; i < 2; i++) assert.equal(allow(victim, 2, 3_600_000, now), true);
  for (let i = 0; i < 50_001; i++) allow(`flood-${i}`, 5, 1000, now);
  assert.equal(allow(victim, 2, 3_600_000, now + 60_000), false, "still blocked after the memory guard ran");
});

test("clientIp prefers nginx x-real-ip over a spoofable x-forwarded-for", () => {
  const req = new NextRequest("http://x/", { headers: { "x-real-ip": "1.1.1.1", "x-forwarded-for": "9.9.9.9" } });
  assert.equal(clientIp(req), "1.1.1.1");
});

test("parseOptionalImei2 accepts empty, rejects invalid or duplicate", () => {
  const a = randomImei();
  const b = randomImei();
  assert.equal(parseOptionalImei2("", a), null);
  assert.equal(parseOptionalImei2(b, a), b === a ? "invalid" : b);
  assert.equal(parseOptionalImei2(a, a), "invalid");
  assert.equal(parseOptionalImei2("123456789012345", a), "invalid");
});

test("dual-SIM phone is found by its second IMEI", async () => {
  const store = await newStore();
  const imei = randomImei();
  const imei2 = randomImei();
  await addRecord(store.id, imei, imei2, "APPROVED");
  const res = await lookupImei(imei2);
  assert.equal(res.verdict, "INSTALLMENT");
  assert.equal(res.activeRecord?.imei, imei);
});

test("registry sync stores imei2 and rejects a bad one", async () => {
  const imei = randomImei();
  const imei2 = randomImei();
  const req = (body: unknown) =>
    new NextRequest("http://localhost/api/v1/registry/sync", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": "test-registry-key" },
      body: JSON.stringify(body),
    });
  const base = { imei, status: "INSTALLMENT", externalRef: `d-${imei}`, storeName: "S" };
  assert.equal((await syncPost(req({ ...base, imei2: "111" }))).status, 400);
  assert.equal((await syncPost(req({ ...base, imei2 }))).status, 200);
  assert.equal((await lookupImei(imei2)).verdict, "INSTALLMENT");
});

test("verifying a store publishes its pending records", async () => {
  const store = await newStore();
  const imei = randomImei();
  await addRecord(store.id, imei, null, "PENDING");
  assert.equal((await lookupImei(imei)).verdict, "NOT_FOUND", "pending records stay hidden");
  await setPartnerVerification(store.id, true);
  assert.equal((await lookupImei(imei)).verdict, "INSTALLMENT");
});

test("a check of an active record shows up in the store's alerts; owner can delete it", async () => {
  const store = await newStore();
  const other = await newStore();
  const imei = randomImei();
  const rec = await addRecord(store.id, imei, null, "APPROVED");
  await lookupImei(imei);
  const { data: alerts } = await getStoreAlerts(store.id);
  assert.ok(alerts.some((a) => a.imei === imei));

  assert.equal((await deleteOwnRecord(rec.id, other.id)).data, false, "other stores cannot delete it");
  assert.equal((await deleteOwnRecord(rec.id, store.id)).data, true);
  assert.equal((await lookupImei(imei)).verdict, "NOT_FOUND");
});

test("dispute is linked to the record, listed for admin, and leaves the list once resolved", async () => {
  const store = await newStore();
  const imei = randomImei();
  const rec = await addRecord(store.id, imei, null, "APPROVED");
  const { data: dispute } = await createDispute({ imei, phone: "+998901234567", message: "Already paid in full" });
  assert.equal(dispute.imeiRecordId, rec.id);
  assert.ok((await listOpenDisputes()).data.some((d) => d.id === dispute.id));
  assert.equal((await resolveDispute(dispute.id)).data, true);
  assert.ok(!(await listOpenDisputes()).data.some((d) => d.id === dispute.id));
  assert.equal((await resolveDispute("missing")).data, false);
});

test("extractImei pulls the first valid IMEI out of a scanned value", () => {
  const imei = randomImei();
  assert.equal(extractImei(`IMEI1:${imei}/IMEI2:000`), imei);
  assert.equal(extractImei("123456789012345"), null);
});

test("extractImeis returns both IMEIs of a dual-SIM label, deduplicated", () => {
  const a = randomImei();
  const b = randomImei();
  assert.deepEqual(extractImeis(`IMEI1:${a} IMEI2:${b} IMEI1:${a}`), a === b ? [a] : [a, b]);
  // Concatenated without separator, as some QR codes encode them.
  assert.deepEqual(extractImeis(`${a}${b}`).slice(0, 1), [a]);
  assert.deepEqual(extractImeis("no digits here"), []);
});

test("an EID or ICCID on the box label never yields an IMEI", () => {
  const imei = "352099001761481";
  // 32-digit EID and 20-digit ICCID, each with a Luhn-valid 15-digit stretch inside.
  const eid = `8904903${imei}0000000000`;
  const iccid = `89998${imei}`;
  assert.deepEqual(extractImeis(eid), []);
  assert.deepEqual(extractImeis(iccid), []);
  assert.deepEqual(extractImeisFromText(`EID ${eid}\nICCID ${iccid}\nIMEI ${imei}`), [imei]);
  // Printed in groups of four, as on many labels.
  assert.deepEqual(extractImeisFromText("EID 8904 9033 5209 9001 7614 8100 0000 0000"), []);
  assert.deepEqual(extractImeisFromText(`EID 8904903 ${imei} 0000000000`), []);
});

test("extractImeis splits two IMEIs joined without a separator", () => {
  const a = "352099001761481";
  const b = randomImei();
  assert.deepEqual(extractImeis(`${a}${b}`), [a, b]);
});

test("extractImeisFromText reads printed IMEIs from photo OCR text", () => {
  const a = "352099001761481"; // Luhn-valid
  const b = randomImei();
  // *#06# screen: each IMEI on its own line, labels around them.
  assert.deepEqual(extractImeisFromText(`IMEI\nIMEI1: ${a}\nIMEI2: ${b}\nMEID: A0000048AB1234`), [a, b]);
  // Box label prints digits in groups.
  assert.deepEqual(extractImeisFromText("IMEI 35 209900 176148 1"), [a]);
  // OCR misreads: O for 0, l for 1, S for 5.
  assert.deepEqual(extractImeisFromText("IMEI1: 3S2O99OO l76l48l"), [a]);
  // Two grouped IMEIs on one line stay separate.
  assert.deepEqual(extractImeisFromText(`IMEI1 35 209900 176148 1 IMEI2 ${b}`), [a, b]);
  // A Luhn-invalid number and plain words yield nothing.
  assert.deepEqual(extractImeisFromText("IMEI 352099001761482\nSerial: SOLD 2024"), []);
});

test("demo backend is in use for these tests", async () => {
  const { backend } = await withDb(async () => true, () => ({ result: true }));
  assert.equal(backend, "demo");
});

test("parseOptionalSerial normalizes case/dashes and rejects junk", () => {
  assert.equal(parseOptionalSerial(""), null);
  assert.equal(parseOptionalSerial(" r58n-12ab cde "), "R58N12ABCDE");
  assert.equal(parseOptionalSerial("AB1"), "invalid", "too short");
  assert.equal(parseOptionalSerial("ABC$123"), "invalid", "symbols");
});

test("serial search finds an approved record (even with a rewritten IMEI) but never a pending one", async () => {
  const store = await newStore();
  const imei = randomImei();
  const serial = `SN${Date.now()}`.slice(0, 20);
  const { data: rec } = await createImeiReport({
    imei, imei2: null, serialNumber: serial, tac: imei.slice(0, 8), brand: "Samsung", model: "A55",
    status: "INSTALLMENT", moderationStatus: "APPROVED", sourceType: "PARTNER", storeName: "Test Nasiya",
    contactInfo: null, description: null, proofUrl: null, contractNumber: null, partnerStoreId: store.id,
  });
  assert.equal(rec.serialNumber, serial);

  const found = await lookupSerial(serial.toLowerCase());
  assert.equal(found.kind, "found");
  assert.ok(found.kind === "found" && found.response.verdict === "INSTALLMENT" && found.response.luhn.normalized === imei);
  assert.equal(found.kind === "found" && found.response.matchedSerial, serial);

  const pendingSerial = `PD${Date.now()}`.slice(0, 20);
  await createImeiReport({
    imei: randomImei(), imei2: null, serialNumber: pendingSerial, tac: "35000000", brand: "X", model: "Y",
    status: "INSTALLMENT", moderationStatus: "PENDING", sourceType: "PARTNER", storeName: "Test Nasiya",
    contactInfo: null, description: null, proofUrl: null, contractNumber: null, partnerStoreId: store.id,
  });
  assert.equal((await lookupSerial(pendingSerial)).kind, "not_found");
  assert.equal((await lookupSerial("!!")).kind, "invalid");
});
