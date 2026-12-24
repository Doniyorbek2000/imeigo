import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { buildValidImei } from "../src/lib/luhn";
import { issueOtp } from "../src/lib/otp";
import { addOwnedPhone, linkReport, registerOwnerAccount } from "../src/lib/owner";
import { createImeiReport } from "../src/lib/store";
import { createFoundReport, findLostPhoneContact } from "../src/lib/found";
import { foundSmsMessage } from "../src/lib/sms";
import { lookupImei } from "../src/lib/imei-service";
import { POST as registerPost } from "../src/app/api/auth/register/route";
import { POST as loginPost } from "../src/app/api/auth/login/route";
import { POST as otpPost } from "../src/app/api/auth/otp/route";

const randomImei = () => buildValidImei(`35891246${String(Math.floor(Math.random() * 1_000_000)).padStart(6, "0")}`);
const randomPhone12 = () => `99893${String(Math.floor(Math.random() * 10_000_000)).padStart(7, "0")}`;
let ipCounter = 0;

/** Each request from its own IP, so the per-IP limits of one test don't spill into the next. */
function post(url: string, body: unknown) {
  ipCounter += 1;
  return new NextRequest(`http://localhost${url}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-real-ip": `10.77.0.${ipCounter}` },
    body: JSON.stringify(body),
  });
}

async function publishedRecord(imei: string, status: "LOST" | "STOLEN" | "CLEAN", extra: Partial<Parameters<typeof createImeiReport>[0]> = {}) {
  return createImeiReport({
    imei,
    tac: imei.slice(0, 8),
    brand: "Samsung",
    model: "Galaxy A55",
    status,
    moderationStatus: "APPROVED",
    sourceType: "COMMUNITY",
    storeName: null,
    contactInfo: null,
    description: null,
    proofUrl: null,
    contractNumber: null,
    submittedById: null,
    ...extra,
  });
}

test("a found LOST or STOLEN phone shows its owner's name and both numbers", async () => {
  const phone12 = randomPhone12();
  const { data } = await registerOwnerAccount({ phone12, name: "Aziza", password: "secret123" });
  assert.ok(data.user);

  const lost = randomImei();
  await publishedRecord(lost, "LOST", { submittedById: data.user.id });
  const contact = await findLostPhoneContact(lost);
  assert.equal(contact?.name, "Aziza");
  assert.deepEqual(contact?.phones, [`+${phone12}`]);

  // A saved phone with a second SIM: the finder gets the extra number first, then the main one (user's choice, 2026-12-24).
  const backup12 = randomPhone12();
  const { data: added } = await addOwnedPhone({ userId: data.user.id, imei: randomImei(), imei2: null, serialNumber: null, label: null, backupPhone: backup12 });
  assert.ok("phone" in added);
  const rec = await publishedRecord(added.phone.imei, "STOLEN", { submittedById: data.user.id });
  await linkReport(added.phone.id, rec.data.id);
  const stolen = await findLostPhoneContact(added.phone.imei);
  assert.equal(stolen?.name, "Aziza");
  assert.deepEqual(stolen?.phones, [`+${backup12}`, `+${phone12}`]);

  // A /report form record keeps both typed numbers in contactInfo ("main · extra"): the finder gets both.
  const typedMain = randomPhone12();
  const typedExtra = randomPhone12();
  const reported = randomImei();
  await publishedRecord(reported, "LOST", { contactInfo: `+${typedMain} · +${typedExtra}` });
  assert.deepEqual((await findLostPhoneContact(reported))?.phones, [`+${typedExtra}`, `+${typedMain}`]);

  assert.equal(await findLostPhoneContact(randomImei()), null);
});

test("a found report reaches the owner's second SIM only, and the SMS waits for its approved template", async () => {
  const { data } = await registerOwnerAccount({ phone12: randomPhone12(), name: "Bobur", password: "secret123" });
  assert.ok(data.user);
  const backup12 = randomPhone12();
  const { data: added } = await addOwnedPhone({ userId: data.user.id, imei: randomImei(), imei2: null, serialNumber: null, label: null, backupPhone: backup12 });
  assert.ok("phone" in added);
  const rec = await publishedRecord(added.phone.imei, "STOLEN", { submittedById: data.user.id });
  await linkReport(added.phone.id, rec.data.id);

  const finder = { finderName: "Topgan", finderPhone: "+998901112233", message: null };
  assert.equal((await createFoundReport({ imei: added.phone.imei, ...finder })).ownerBackup12, backup12);

  // No saved phone with a second SIM: nobody to text, the main number is never used.
  const bare = randomImei();
  await publishedRecord(bare, "LOST", { submittedById: data.user.id });
  assert.equal((await createFoundReport({ imei: bare, ...finder })).ownerBackup12, null);

  delete process.env.ESKIZ_FOUND_TEMPLATE;
  assert.equal(foundSmsMessage("+998901112233"), null);
  process.env.ESKIZ_FOUND_TEMPLATE = "1";
  assert.match(foundSmsMessage("+998901112233") ?? "", /raqami: \+998901112233$/);
  delete process.env.ESKIZ_FOUND_TEMPLATE;
});

test("a store's 'Sotdim' record makes a clean verdict that names the store", async () => {
  const imei = randomImei();
  await publishedRecord(imei, "CLEAN", { sourceType: "PARTNER", storeName: "Sotuv Do'koni" });
  const res = await lookupImei(imei);
  assert.equal(res.verdict, "CLEAN");
  assert.equal(res.soldBy?.storeName, "Sotuv Do'koni");
  assert.equal(res.paidOffHistoryCount, 0, "a sale is not a closed credit");
});

test("a store signs up by phone with an SMS code (no email, no STIR) and signs in by phone", async () => {
  const phone12 = randomPhone12();
  const form = { storeName: "Telefon Market", name: "Bobur", city: "Namangan", address: "", phone: `+${phone12}`, password: "secret123" };

  assert.equal((await registerPost(post("/api/auth/register", { ...form, code: "0000" }))).status, 400, "no valid code, no account");

  const code = await issueOtp(phone12, "STORE_REGISTER");
  assert.ok("code" in code);
  const reg = await registerPost(post("/api/auth/register", { ...form, code: code.code }));
  assert.equal(reg.status, 201);
  const body = await reg.json();
  assert.equal(body.partnerStore.storeName, "Telefon Market");
  assert.equal(body.partnerStore.verified, false, "the admin still verifies new stores");

  const login = await loginPost(post("/api/auth/login", { storePhone: `+${phone12}`, password: "secret123" }));
  assert.equal(login.status, 200);
  assert.ok((await login.json()).partnerStore);
  // The "Mening telefonlarim" form sends { phone }: a store signing in there must get in too.
  const viaOwnerForm = await loginPost(post("/api/auth/login", { phone: phone12.slice(3), password: "secret123" }));
  assert.equal(viaOwnerForm.status, 200);
  assert.ok((await viaOwnerForm.json()).partnerStore);

  const again = await otpPost(post("/api/auth/otp", { phone: `+${phone12}`, purpose: "STORE_REGISTER" }));
  assert.equal(again.status, 409, "a registered store number gets no new sign-up code");
});

test("an IMEI nobody registered is NOT_FOUND; an owner-registered one is CLEAN and says so", async () => {
  const unknown = await lookupImei(randomImei());
  assert.equal(unknown.verdict, "NOT_FOUND");
  assert.equal(unknown.ownerRegistered, false);

  const { data } = await registerOwnerAccount({ phone12: randomPhone12(), name: "Sardor", password: "secret123" });
  assert.ok(data.user);
  const imei = randomImei();
  const imei2 = randomImei();
  await addOwnedPhone({ userId: data.user.id, imei, imei2, serialNumber: null, label: null });

  for (const checked of [imei, imei2]) {
    const res = await lookupImei(checked);
    assert.equal(res.verdict, "CLEAN", "registered by its owner, so it is in the database");
    assert.equal(res.ownerRegistered, true);
  }
});
