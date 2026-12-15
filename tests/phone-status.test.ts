import test from "node:test";
import assert from "node:assert/strict";
import { buildValidImei } from "../src/lib/luhn";
import { lookupImei } from "../src/lib/imei-service";
import { addOwnedPhone, listOwnedPhones, registerOwnerAccount } from "../src/lib/owner";
import { moderateImeiRecord } from "../src/lib/store";
import { adminSetImeiStatus, closeVerifiedReport, listPhonesByNumber, publishVerifiedReport } from "../src/lib/phone-status";

function randomImei(): string {
  return buildValidImei(`35891245${String(Math.floor(Math.random() * 1_000_000)).padStart(6, "0")}`);
}

function randomPhone12(): string {
  return `99891${String(Math.floor(Math.random() * 10_000_000)).padStart(7, "0")}`;
}

async function ownerWithPhone(extra: { holderPhone?: string; backupPhone?: string } = {}) {
  const phone12 = randomPhone12();
  const { data: res } = await registerOwnerAccount({ phone12, name: "Test Egasi", password: "secret123" });
  assert.ok(res.user);
  const { data: added } = await addOwnedPhone({
    userId: res.user.id,
    imei: randomImei(),
    imei2: null,
    serialNumber: null,
    label: null,
    holderName: extra.holderPhone ? "Opa" : null,
    holderPhone: extra.holderPhone ?? null,
    backupPhone: extra.backupPhone ?? null,
  });
  assert.ok("phone" in added);
  return { phone12, userId: res.user.id, phone: added.phone };
}

test("a phone is found by the account number, the holder's number and the backup SIM", async () => {
  const holder = randomPhone12();
  const backup = randomPhone12();
  const { phone12, phone } = await ownerWithPhone({ holderPhone: holder, backupPhone: backup });
  for (const n of [phone12, holder, backup]) {
    assert.ok((await listPhonesByNumber(n)).some((p) => p.id === phone.id), n);
  }
  assert.equal((await listPhonesByNumber(randomPhone12())).length, 0);
});

test("an SMS-verified report waits for moderation, goes public once approved, and found closes it", async () => {
  const { userId, phone } = await ownerWithPhone();
  const pending = await publishVerifiedReport({ phone, status: "STOLEN", contact: "+998901112233", note: "SMS-kod bilan tasdiqlangan" });
  assert.ok(pending);
  const [view] = (await listOwnedPhones(userId)).data.filter((p) => p.id === phone.id);
  assert.equal(view.reportState, "PENDING");
  assert.equal((await lookupImei(phone.imei)).activeRecord, null, "not public before an admin approves");

  await moderateImeiRecord(pending.id, "APPROVE");
  assert.equal((await lookupImei(phone.imei)).activeRecord?.status, "STOLEN");

  // A second change re-labels the same record instead of adding one.
  await publishVerifiedReport({ phone: view, status: "LOST", contact: "+998901112233", note: "Yo'qoldi" });
  assert.equal((await lookupImei(phone.imei)).activeRecord?.status, "LOST");

  const [again] = (await listOwnedPhones(userId)).data.filter((p) => p.id === phone.id);
  assert.equal(await closeVerifiedReport(again), true);
  assert.equal((await lookupImei(phone.imei)).activeRecord, null);
});

test("admin status replaces open records and CLEAN closes them", async () => {
  const { userId, phone } = await ownerWithPhone();
  await publishVerifiedReport({ phone, status: "STOLEN", contact: "+998901112233", note: "x" });

  const set = await adminSetImeiStatus(phone.imei, "INSTALLMENT", "Admin");
  assert.equal(set.closed, 1);
  assert.deepEqual(set.ownerIds, [userId]);
  assert.equal((await lookupImei(phone.imei)).activeRecord?.status, "INSTALLMENT");

  const cleared = await adminSetImeiStatus(phone.imei, "CLEAN", "Admin");
  assert.equal(cleared.closed, 1);
  assert.equal((await lookupImei(phone.imei)).activeRecord, null);
});

test("an SMS-proven number can only change phones linked to it", async () => {
  const { applyLostAction } = await import("../src/lib/lost-verified");
  const a = await ownerWithPhone();
  const b = await ownerWithPhone();
  assert.equal(await applyLostAction({ phone12: a.phone12, phoneId: b.phone.id, action: "STOLEN", store: null }), "NOT_LINKED");
  assert.equal(await applyLostAction({ phone12: a.phone12, phoneId: a.phone.id, action: "FOUND", store: null }), "NOTHING_OPEN");
  assert.equal(await applyLostAction({ phone12: a.phone12, phoneId: a.phone.id, action: "LOST", store: null }), "DONE");
  const [view] = (await listOwnedPhones(a.userId)).data.filter((p) => p.id === a.phone.id);
  assert.equal(view.reportState, "PENDING");
  assert.equal((await lookupImei(a.phone.imei)).verdict, "CLEAN", "an unmoderated report never reaches buyers");
});

test("an admin STOLEN flag can't be closed by an account that merely saved the IMEI", async () => {
  const { userId, phone } = await ownerWithPhone();
  await adminSetImeiStatus(phone.imei, "STOLEN", "test-admin");
  const [view] = (await listOwnedPhones(userId)).data.filter((p) => p.id === phone.id);
  assert.ok(view.reportRecordId, "the saved phone is linked to the admin record");
  assert.equal(await closeVerifiedReport(view), false);
  assert.equal((await lookupImei(phone.imei)).verdict, "DANGER");
});

test("an admin flag set by IMEI2 also flags the phone's IMEI1", async () => {
  const phone12 = randomPhone12();
  const { data: res } = await registerOwnerAccount({ phone12, name: "Ikki SIM", password: "secret123" });
  assert.ok(res.user);
  const imei1 = randomImei();
  const imei2 = randomImei();
  const { data: added } = await addOwnedPhone({
    userId: res.user.id, imei: imei1, imei2, serialNumber: null, label: null, holderName: null, holderPhone: null, backupPhone: null,
  });
  assert.ok("phone" in added);
  await adminSetImeiStatus(imei2, "LOST", "test-admin");
  assert.equal((await lookupImei(imei1)).verdict, "DANGER");
});
