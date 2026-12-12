import test from "node:test";
import assert from "node:assert/strict";
import * as crypto from "crypto";
import { parseNewStoreInput } from "../src/lib/new-store";
import { authenticateMdmUser, createStoreWithAdmin, getAdminOverview } from "../src/lib/store";

const VALID = {
  name: "Ali Mobile",
  ownerName: "Ali Valiyev",
  phone: "90 123 45 67",
  city: "Chust",
  credits: "15",
  email: " Ali@Example.UZ ",
  password: "",
};

test("new store input: normalizes phone and email, generates a password when empty", () => {
  const r = parseNewStoreInput(VALID);
  assert.ok(r.ok);
  assert.equal(r.value.phone, "+998901234567");
  assert.equal(r.value.email, "ali@example.uz");
  assert.equal(r.value.licenseCredits, 15);
  assert.equal(r.value.city, "Chust");
  assert.equal(r.generatedPassword, true);
  assert.ok(r.value.password.length >= 12);
});

test("new store input: keeps a given password and accepts +998 phones", () => {
  const r = parseNewStoreInput({ ...VALID, phone: "+998 (90) 123-45-67", password: "Strong-pass-1" });
  assert.ok(r.ok);
  assert.equal(r.value.phone, "+998901234567");
  assert.equal(r.value.password, "Strong-pass-1");
  assert.equal(r.generatedPassword, false);
});

test("new store input: rejects bad fields with a clear message", () => {
  const cases: Array<[Record<string, unknown>, RegExp]> = [
    [{ ...VALID, name: "A" }, /nomi/i],
    [{ ...VALID, ownerName: "" }, /egasi/i],
    [{ ...VALID, phone: "12345" }, /telefon/i],
    [{ ...VALID, email: "not-an-email" }, /email/i],
    [{ ...VALID, password: "short" }, /parol/i],
    [{ ...VALID, credits: "-1" }, /kredit/i],
    [{ ...VALID, credits: "1.5" }, /kredit/i],
  ];
  for (const [input, message] of cases) {
    const r = parseNewStoreInput(input);
    assert.equal(r.ok, false, JSON.stringify(input));
    if (!r.ok) assert.match(r.error, message);
  }
  assert.equal(parseNewStoreInput(null).ok, false);
});

test("store self sign-up: password is required, credits are always 0", () => {
  const noPassword = parseNewStoreInput({ ...VALID, password: "" }, { selfSignup: true });
  assert.equal(noPassword.ok, false);
  if (!noPassword.ok) assert.match(noPassword.error, /parol/i);

  const r = parseNewStoreInput({ ...VALID, credits: "500", password: "Store-pass-123" }, { selfSignup: true });
  assert.ok(r.ok);
  assert.equal(r.value.licenseCredits, 0);
  assert.equal(r.generatedPassword, false);
});

test("self-registered store starts unverified and can log in", async () => {
  const email = `self-${crypto.randomBytes(4).toString("hex")}@test.uz`;
  const created = await createStoreWithAdmin(
    { name: "Self Mobile", ownerName: "Owner", phone: "+998901112244", city: "Toshkent", licenseCredits: 0, email, password: "Store-pass-123" },
    { isVerified: false },
  );
  assert.ok(created.ok);
  assert.equal(created.store.isVerified, false);
  const login = await authenticateMdmUser(email, "Store-pass-123");
  assert.equal(login?.store?.isVerified, false);
});

test("createStoreWithAdmin: store appears, its admin can log in, the email cannot be reused", async () => {
  const email = `store-${crypto.randomBytes(4).toString("hex")}@test.uz`;
  const input = { name: "Test Mobile", ownerName: "Test Owner", phone: "+998901112233", city: "Toshkent", licenseCredits: 3, email, password: "Store-pass-123" };

  const created = await createStoreWithAdmin(input);
  assert.ok(created.ok);
  assert.equal(created.store.name, "Test Mobile");
  assert.equal(created.store.isVerified, true);

  const login = await authenticateMdmUser(email, "Store-pass-123");
  assert.equal(login?.user.role, "STORE_ADMIN");
  assert.equal(login?.store?.id, created.store.id);

  const overview = await getAdminOverview();
  assert.ok(overview.stores.some((s) => s.id === created.store.id));

  const again = await createStoreWithAdmin({ ...input, name: "Other" });
  assert.equal(again.ok, false);
  if (!again.ok) assert.equal(again.code, "EMAIL_TAKEN");
});
