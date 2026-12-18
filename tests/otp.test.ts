import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { authenticateUser } from "../src/lib/store";
import { issueOtp, verifyOtp, OTP_MAX_ATTEMPTS, OTP_MAX_ATTEMPTS_PER_DAY, OTP_MAX_SENDS_PER_HOUR, OTP_RESEND_COOLDOWN_MS, OTP_TTL_MS } from "../src/lib/otp";
import { ownerLoginKey, registerOwnerAccount } from "../src/lib/owner";
import { otpMessage, sendSms, SmsUnavailableError } from "../src/lib/sms";
import { POST as otpPost } from "../src/app/api/auth/otp/route";
import { POST as registerPost } from "../src/app/api/auth/owner-register/route";
import { POST as resetPost } from "../src/app/api/auth/owner-reset/route";

function randomPhone12(): string {
  return `99893${String(Math.floor(Math.random() * 10_000_000)).padStart(7, "0")}`;
}

function post(url: string, body: unknown) {
  return new NextRequest(`http://localhost${url}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function issued(phone12: string, purpose: "REGISTER" | "RESET", now = Date.now()): Promise<string> {
  const res = await issueOtp(phone12, purpose, now);
  assert.ok("code" in res, JSON.stringify(res));
  assert.match(res.code, /^\d{4}$/, "4 digits, as in the Eskiz-approved template");
  return res.code;
}

test("a code works once, only for its purpose, and not after it expires", async () => {
  const phone = randomPhone12();
  const code = await issued(phone, "REGISTER");
  assert.equal(await verifyOtp(phone, "RESET", code), false, "a sign-up code cannot reset a password");
  assert.equal(await verifyOtp(phone, "REGISTER", code), true);
  assert.equal(await verifyOtp(phone, "REGISTER", code), false, "already used");

  const later = Date.now() + OTP_RESEND_COOLDOWN_MS + 1000;
  const second = await issued(phone, "REGISTER", later);
  assert.equal(await verifyOtp(phone, "REGISTER", second, later + OTP_TTL_MS + 1000), false, "expired");
});

test("wrong guesses lock the code after the attempt limit", async () => {
  const phone = randomPhone12();
  const code = await issued(phone, "REGISTER");
  const wrong = code === "0000" ? "1111" : "0000";
  for (let i = 0; i < OTP_MAX_ATTEMPTS; i++) assert.equal(await verifyOtp(phone, "REGISTER", wrong), false);
  assert.equal(await verifyOtp(phone, "REGISTER", code), false, "the right code no longer works once locked");
});

test("new codes do not reset the guess budget: a number locks after the daily attempt cap", async () => {
  const phone = randomPhone12();
  const start = Date.now();
  let used = 0;
  // Hours apart so the hourly send cap never blocks; each code gets its full per-code attempts.
  for (let hour = 0; used < OTP_MAX_ATTEMPTS_PER_DAY; hour++) {
    const at = start + hour * 61 * 60 * 1000;
    const code = await issued(phone, "RESET", at);
    const wrong = code === "0000" ? "1111" : "0000";
    for (let i = 0; i < OTP_MAX_ATTEMPTS && used < OTP_MAX_ATTEMPTS_PER_DAY; i++, used++) {
      assert.equal(await verifyOtp(phone, "RESET", wrong, at + 1000), false);
    }
  }
  const at = start + 10 * 61 * 60 * 1000;
  const fresh = await issued(phone, "RESET", at);
  assert.equal(await verifyOtp(phone, "RESET", fresh, at + 1000), false, "even the right code is refused for the rest of the day");
  const nextDay = at + 25 * 60 * 60 * 1000;
  const tomorrow = await issued(phone, "RESET", nextDay);
  assert.equal(await verifyOtp(phone, "RESET", tomorrow, nextDay + 1000), true, "the budget renews after 24 hours");
});

test("sends to one number are throttled: 60 s cooldown and an hourly cap", async () => {
  const phone = randomPhone12();
  const start = Date.now();
  await issued(phone, "REGISTER", start);
  assert.deepEqual(await issueOtp(phone, "REGISTER", start + 1000), { error: "CODE_COOLDOWN" });
  for (let i = 1; i < OTP_MAX_SENDS_PER_HOUR; i++) await issued(phone, "REGISTER", start + i * (OTP_RESEND_COOLDOWN_MS + 1000));
  const next = start + OTP_MAX_SENDS_PER_HOUR * (OTP_RESEND_COOLDOWN_MS + 1000);
  assert.deepEqual(await issueOtp(phone, "REGISTER", next), { error: "CODE_LIMIT" });
});

test("sign-up needs the SMS code; reset sets a new password and signs in", async () => {
  const phone = randomPhone12();
  const body = { phone: `+${phone}`, name: "Test Egasi", password: "secret123" };

  const noCode = await registerPost(post("/api/auth/owner-register", { ...body, code: "1234" }));
  assert.equal(noCode.status, 400);
  assert.equal((await noCode.json()).error, "INVALID_CODE");

  const code = await issued(phone, "REGISTER");
  const ok = await registerPost(post("/api/auth/owner-register", { ...body, code }));
  assert.equal(ok.status, 201);
  assert.match(ok.headers.get("set-cookie") ?? "", /imei_uz_session=/);

  const resetCode = await issued(phone, "RESET", Date.now() + OTP_RESEND_COOLDOWN_MS + 1000);
  const reset = await resetPost(post("/api/auth/owner-reset", { phone: body.phone, code: resetCode, password: "newpass456" }));
  assert.equal(reset.status, 200);
  assert.equal((await authenticateUser(ownerLoginKey(phone), "secret123")).data, null, "old password no longer works");
  assert.ok((await authenticateUser(ownerLoginKey(phone), "newpass456")).data);
});

test("code request: no SMS for a taken number on sign-up, silent success for an unknown number on reset", async () => {
  const taken = randomPhone12();
  await registerOwnerAccount({ phone12: taken, name: "Bor", password: "secret123" });
  const dup = await otpPost(post("/api/auth/otp", { phone: taken, purpose: "REGISTER" }));
  assert.equal(dup.status, 409);

  const unknown = randomPhone12();
  const reset = await otpPost(post("/api/auth/otp", { phone: unknown, purpose: "RESET" }));
  assert.equal(reset.status, 200);
  assert.ok("code" in (await issueOtp(unknown, "RESET")), "no code was issued (no cooldown), so no SMS was paid for");
});

test("Eskiz client logs in, sends the form fields, and re-logs in once on an expired token", async (t) => {
  const env = { ...process.env };
  t.after(() => {
    process.env = env;
  });
  process.env.ESKIZ_EMAIL = "shop@example.uz";
  process.env.ESKIZ_PASSWORD = "test-only";
  delete process.env.ESKIZ_FROM;
  delete process.env.ESKIZ_SMS_TEMPLATE;

  const calls: { url: string; auth: string | null; form: Record<string, string> }[] = [];
  let tokens = 0;
  let sends = 0;
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    const form = Object.fromEntries((init.body as FormData).entries()) as Record<string, string>;
    calls.push({ url, auth: new Headers(init.headers).get("authorization"), form });
    if (url.endsWith("/auth/login")) return Response.json({ data: { token: `tok${++tokens}` } });
    sends += 1;
    return sends === 1 ? new Response("Expired", { status: 401 }) : Response.json({ id: "1", status: "waiting" });
  });

  await sendSms("998901234567", otpMessage("1234"));
  assert.deepEqual(
    calls.map((c) => [c.url.replace("https://notify.eskiz.uz/api", ""), c.auth]),
    [
      ["/auth/login", null],
      ["/message/sms/send", "Bearer tok1"],
      ["/auth/login", null],
      ["/message/sms/send", "Bearer tok2"],
    ]
  );
  assert.deepEqual(calls[3].form, {
    mobile_phone: "998901234567",
    message: "Kodni hech kimga bermang! IMEI Go ilovasiga kirish uchun tasdiqlash kodi: 1234",
    from: "4546",
  });
});

test("handover/transfer texts go out only after ESKIZ_PURPOSE_TEMPLATES=1, matching the wording sent to Eskiz", (t) => {
  const env = { ...process.env };
  t.after(() => {
    process.env = env;
  });
  delete process.env.ESKIZ_SMS_TEMPLATE;
  delete process.env.ESKIZ_PURPOSE_TEMPLATES;
  const generic = otpMessage("0000");
  assert.equal(otpMessage("0000", "HANDOVER"), generic, "unapproved texts are never sent");

  process.env.ESKIZ_PURPOSE_TEMPLATES = "1";
  // Character counts as shown in the Eskiz cabinet (117 and 121): a changed letter would not be delivered.
  assert.equal(otpMessage("0000", "TRANSFER").length, 117);
  assert.equal(otpMessage("0000", "HANDOVER").length, 121);
  assert.equal(otpMessage("0000"), generic, "sign-up and lost codes keep the approved generic text");
});

test("without Eskiz credentials, production refuses to send instead of pretending", async (t) => {
  const env = { ...process.env };
  t.after(() => {
    process.env = env;
  });
  delete process.env.ESKIZ_EMAIL;
  (process.env as Record<string, string>).NODE_ENV = "production";
  await assert.rejects(sendSms("998901234567", "x"), SmsUnavailableError);
});
