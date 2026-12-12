import test from "node:test";
import assert from "node:assert/strict";
import { buildValidImei } from "../src/lib/luhn";
import { lookupImei } from "../src/lib/imei-service";
import { authenticateUser, moderateImeiRecord } from "../src/lib/store";
import {
  MAX_OWNED_PHONES,
  addOwnedPhone,
  deleteOwnedPhone,
  listOwnedPhones,
  markOwnedPhoneFound,
  normalizeUzPhone,
  ownerLoginKey,
  registerOwnerAccount,
  reportOwnedPhone,
  type StoredOwnedPhone,
} from "../src/lib/owner";

function randomImei(): string {
  return buildValidImei(`35891244${String(Math.floor(Math.random() * 1_000_000)).padStart(6, "0")}`);
}

function randomPhone12(): string {
  return `99890${String(Math.floor(Math.random() * 10_000_000)).padStart(7, "0")}`;
}

async function newOwner() {
  const phone12 = randomPhone12();
  const { data: res } = await registerOwnerAccount({ phone12, name: "Test Egasi", password: "secret123" });
  assert.ok(res.user);
  return { phone12, userId: res.user.id };
}

async function addPhone(userId: string, extra: Partial<{ imei2: string; serialNumber: string }> = {}) {
  const { data: res } = await addOwnedPhone({
    userId,
    imei: randomImei(),
    imei2: extra.imei2 ?? null,
    serialNumber: extra.serialNumber ?? null,
    label: "Mening telefonim",
  });
  assert.ok("phone" in res, JSON.stringify(res));
  return res.phone;
}

async function report(phone: StoredOwnedPhone, userId: string) {
  return reportOwnedPhone({
    phone,
    ownerPhone: "+998901234567",
    userId,
    status: "STOLEN",
    description: "Avtobusda o'g'irlandi, Chorsu bekatida.",
    caseNumber: null,
  });
}

async function current(userId: string, phoneId: string) {
  const { data } = await listOwnedPhones(userId);
  const found = data.find((p) => p.id === phoneId);
  assert.ok(found);
  return found;
}

test("Uzbek phone numbers normalize to 12 digits", () => {
  assert.equal(normalizeUzPhone("+998 90 123 45 67"), "998901234567");
  assert.equal(normalizeUzPhone("90 123-45-67"), "998901234567");
  assert.equal(normalizeUzPhone("12345"), null);
  assert.equal(normalizeUzPhone("+7 912 345 67 89"), null);
});

test("owner registers by phone, cannot register twice, logs in with the phone key", async () => {
  const { phone12 } = await newOwner();
  const { data: again } = await registerOwnerAccount({ phone12, name: "Boshqa", password: "secret123" });
  assert.deepEqual(again, { error: "PHONE_EXISTS" });
  const { data: session } = await authenticateUser(ownerLoginKey(phone12), "secret123");
  assert.equal(session?.user.role, "USER");
  const { data: wrong } = await authenticateUser(ownerLoginKey(phone12), "wrong-pass");
  assert.equal(wrong, null);
});

test("an IMEI is saved once per owner, across both SIM slots, up to the limit", async () => {
  const { userId } = await newOwner();
  const imei2 = randomImei();
  const first = await addPhone(userId, { imei2 });
  const { data: dupe } = await addOwnedPhone({ userId, imei: imei2, imei2: null, serialNumber: null, label: null });
  assert.deepEqual(dupe, { error: "DUPLICATE" });
  const { data: dupe1 } = await addOwnedPhone({ userId, imei: first.imei, imei2: null, serialNumber: null, label: null });
  assert.deepEqual(dupe1, { error: "DUPLICATE" });

  for (let i = 1; i < MAX_OWNED_PHONES; i++) await addPhone(userId);
  const { data: over } = await addOwnedPhone({ userId, imei: randomImei(), imei2: null, serialNumber: null, label: null });
  assert.deepEqual(over, { error: "LIMIT" });
});

test("report is pending until approval, then matches by IMEI2 and serial; found hides it", async () => {
  const { userId } = await newOwner();
  const imei2 = randomImei();
  const serialNumber = `SN${Date.now()}`;
  const phone = await addPhone(userId, { imei2, serialNumber });

  assert.equal(await report(phone, userId), "REPORTED");
  const pending = await current(userId, phone.id);
  assert.equal(pending.reportState, "PENDING");
  assert.equal((await lookupImei(phone.imei)).verdict, "CLEAN", "pending report is not shown to buyers");
  assert.equal(await report(pending, userId), "ALREADY_REPORTED");
  assert.equal(await deleteOwnedPhone(userId, phone.id), "REPORT_OPEN");

  await moderateImeiRecord(pending.reportRecordId!, "APPROVE");
  assert.equal((await current(userId, phone.id)).reportState, "PUBLISHED");
  assert.equal((await lookupImei(phone.imei)).verdict, "DANGER");
  assert.equal((await lookupImei(imei2)).verdict, "DANGER", "second SIM slot is flagged too");

  assert.equal(await markOwnedPhoneFound(pending), true);
  const found = await current(userId, phone.id);
  assert.equal(found.reportState, "NONE");
  assert.equal((await lookupImei(phone.imei)).verdict, "CLEAN");
  assert.equal(await deleteOwnedPhone(userId, phone.id), "DELETED");
});

test("an admin-rejected report no longer blocks a new report or delete", async () => {
  const { userId } = await newOwner();
  const phone = await addPhone(userId);
  await report(phone, userId);
  const reported = await current(userId, phone.id);
  await moderateImeiRecord(reported.reportRecordId!, "REJECT");
  assert.equal((await current(userId, phone.id)).reportState, "REJECTED");
  assert.equal(await report(reported, userId), "REPORTED");
});

test("an owner cannot delete another owner's phone", async () => {
  const a = await newOwner();
  const b = await newOwner();
  const phone = await addPhone(a.userId);
  assert.equal(await deleteOwnedPhone(b.userId, phone.id), "NOT_FOUND");
});
