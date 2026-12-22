import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { issueOtp } from "../src/lib/otp";
import { signSessionToken, verifySessionToken } from "../src/lib/auth";
import { addOwnedPhone, deleteOwnerAccount, resetOwnerPassword, getOwnerAccount, isEmailTaken, listOwnedPhones, normalizeEmail, ownerExists, registerOwnerAccount, setOwnerEmail } from "../src/lib/owner";
import { DICTIONARIES, withoutWalletPitch } from "../src/lib/i18n";
import { prisma } from "../src/lib/prisma";
import { registerPartnerAccount, withDb } from "../src/lib/store";
import { detectPlatform, isInAppBrowser, isIosBrowser, isIosStoreApp } from "../src/lib/install-detect";
import { POST as loginPost } from "../src/app/api/auth/login/route";
import { POST as registerPost } from "../src/app/api/auth/owner-register/route";

function randomPhone12(): string {
  return `99894${String(Math.floor(Math.random() * 10_000_000)).padStart(7, "0")}`;
}

function randomEmail(): string {
  return `owner${Date.now()}${Math.floor(Math.random() * 1000)}@Example.uz`;
}

function post(url: string, body: unknown) {
  return new NextRequest(`http://localhost${url}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function newOwner(email: string | null = null) {
  const phone12 = randomPhone12();
  const { data } = await registerOwnerAccount({ phone12, name: "Test Egasi", password: "secret123", email });
  assert.ok(data.user, JSON.stringify(data));
  return { phone12, userId: data.user.id };
}

test("emails are lowercased and validated", () => {
  assert.equal(normalizeEmail("  Ali@Gmail.COM "), "ali@gmail.com");
  assert.equal(normalizeEmail("ali@gmail"), null);
  assert.equal(normalizeEmail("ali gmail.com"), null);
  assert.equal(normalizeEmail(`${"a".repeat(250)}@x.uz`), null);
});

test("owner signs in with the email given at sign-up, or with the phone", async () => {
  const email = randomEmail();
  const phone = randomPhone12();
  const code = await issueOtp(phone, "REGISTER");
  assert.ok("code" in code);
  const reg = await registerPost(
    post("/api/auth/owner-register", { phone, name: "Test", password: "secret123", email, code: code.code })
  );
  assert.equal(reg.status, 201);

  const byEmail = await loginPost(post("/api/auth/login", { email: email.toUpperCase(), password: "secret123" }));
  assert.equal(byEmail.status, 200);
  assert.match(byEmail.headers.get("set-cookie") ?? "", /imei_uz_session=/);
  assert.equal((await loginPost(post("/api/auth/login", { phone, password: "secret123" }))).status, 200);
  assert.equal((await loginPost(post("/api/auth/login", { email, password: "wrong-pass" }))).status, 401);
});

test("an email can belong to only one account", async () => {
  const email = normalizeEmail(randomEmail())!;
  const first = await newOwner(email);
  assert.equal(await isEmailTaken(email), true);
  assert.equal(await isEmailTaken(email, first.userId), false, "the owner's own email is not a conflict");

  const { data } = await registerOwnerAccount({ phone12: randomPhone12(), name: "Ikkinchi", password: "secret123", email });
  assert.deepEqual(data, { error: "EMAIL_EXISTS" });
  const second = await newOwner();
  assert.equal(await setOwnerEmail(second.userId, email), "EMAIL_EXISTS");
  // Store/admin logins are emails too: an owner cannot take one.
  assert.equal(await setOwnerEmail(second.userId, "admin@imeicheck.uz"), "EMAIL_EXISTS");
});

test("an owner adds, changes and removes the email login later", async () => {
  const owner = await newOwner();
  const email = normalizeEmail(randomEmail())!;
  assert.equal(await setOwnerEmail(owner.userId, email), "OK");
  assert.equal((await loginPost(post("/api/auth/login", { email, password: "secret123" }))).status, 200);

  assert.equal(await setOwnerEmail(owner.userId, null), "OK");
  assert.equal((await loginPost(post("/api/auth/login", { email, password: "secret123" }))).status, 401);
});

test("install guide recognises iPhone, Android and in-app browsers", () => {
  const iphoneSafari =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1";
  const ipad = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15";
  const androidChrome =
    "Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36";
  const androidWebView =
    "Mozilla/5.0 (Linux; Android 14; SM-A546E; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0.0.0 Mobile Safari/537.36";
  const instagramIos = `${iphoneSafari} Instagram 330.0.0.0`;

  assert.equal(detectPlatform(iphoneSafari), "ios");
  assert.equal(detectPlatform(ipad, 5), "ios", "iPad with a desktop user agent");
  assert.equal(detectPlatform(ipad, 0), "other", "a real Mac");
  assert.equal(detectPlatform(androidChrome), "android");
  assert.equal(isInAppBrowser(androidChrome), false);
  assert.equal(isInAppBrowser(androidWebView), true);
  assert.equal(isInAppBrowser(instagramIos), true);
  assert.equal(isIosBrowser(iphoneSafari), true);
  assert.equal(isIosBrowser(instagramIos), false, "Share > Add to Home Screen is missing in Instagram");
});

test("only the App Store build counts as the iOS store app (it hides the wallet)", () => {
  const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148";
  const ipadAsMac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)";
  const android = "Mozilla/5.0 (Linux; Android 16; Pixel 9; wv) AppleWebKit/537.36 Chrome/143.0 Mobile Safari/537.36";
  assert.equal(isIosStoreApp(`${iphone} IMEIUZApp`), true);
  assert.equal(isIosStoreApp(`${ipadAsMac} IMEIUZApp`), true);
  assert.equal(isIosStoreApp(`${android} IMEIUZApp`), false, "Play Market build keeps the wallet");
  assert.equal(isIosStoreApp(iphone), false, "Safari keeps the wallet");
});

test("owner account deletion needs the password and removes the account and its phones", async () => {
  const { phone12, userId } = await newOwner(normalizeEmail(randomEmail()));
  const added = await addOwnedPhone({ userId, imei: "356938035643809", imei2: null, serialNumber: null, label: null });
  assert.ok(added);

  assert.equal(await deleteOwnerAccount(userId, "wrong-pass"), "WRONG_PASSWORD");
  assert.ok(await getOwnerAccount(userId));

  assert.equal(await deleteOwnerAccount(userId, "secret123"), "DELETED");
  assert.equal(await getOwnerAccount(userId), null);
  assert.equal(await ownerExists(phone12), false);
  assert.deepEqual((await listOwnedPhones(userId)).data, []);
  assert.equal((await loginPost(post("/api/auth/login", { phone: phone12, password: "secret123" }))).status, 401);
});

test("a store deletes its own account; its published records stay without it; an admin cannot", async () => {
  const { data } = await registerPartnerAccount({
    email: `shop:${randomPhone12()}`, password: "secret123", name: "Test Do'kon", storeName: "Test Store", city: "Chust", address: "", phone: "+998940000000", taxId: null,
  });
  assert.ok(!("error" in data) && data.partnerStore);
  const userId = data.user.id;
  assert.deepEqual(await getOwnerAccount(userId).then((a) => [a?.isOwner, a?.canDelete]), [false, true]);
  assert.equal(await deleteOwnerAccount(userId, "wrong-pass"), "WRONG_PASSWORD");
  assert.equal(await deleteOwnerAccount(userId, "secret123"), "DELETED");
  assert.equal(await getOwnerAccount(userId), null);

  assert.equal(await deleteOwnerAccount("no-such-user", "secret123"), "NOT_ALLOWED");
  const { data: admin } = await withDb<string | null>(
    async () => (await prisma.user.findFirst({ where: { role: "ADMIN" } }))?.id ?? null,
    (db) => ({ result: db.users.find((u) => u.role === "ADMIN")?.id ?? null }),
  );
  assert.ok(admin);
  assert.equal(await deleteOwnerAccount(admin, "anything"), "NOT_ALLOWED");
});

test("the App Store build's texts never send people to the wallet", () => {
  for (const t of Object.values(DICTIONARIES)) {
    const ios = withoutWalletPitch(t);
    for (const text of [ios.partnerPage.insufficientFunds, ios.myPhones.errors.INSUFFICIENT_FUNDS]) {
      assert.ok(text.length > 10 && !text.includes("→") && text.endsWith(".") && !text.endsWith(".."), text);
    }
  }
});

test("a password reset or account deletion ends the sessions signed before it", async () => {
  const { phone12, userId } = await newOwner();
  const payload = { userId, email: `tel:${phone12}`, name: "Test Egasi", role: "USER" as const, partnerStoreId: null };
  const before = await signSessionToken(payload);
  assert.ok(await verifySessionToken(before), "fresh session works");
  assert.ok(await resetOwnerPassword(phone12, "new-secret-1"));
  assert.equal(await verifySessionToken(before), null, "old session ended by the reset");
  const after = await signSessionToken(payload);
  assert.ok(await verifySessionToken(after), "a session signed after the reset works");
  assert.equal(await deleteOwnerAccount(userId, "new-secret-1"), "DELETED");
  assert.equal(await verifySessionToken(after), null, "a deleted account has no session");
});
