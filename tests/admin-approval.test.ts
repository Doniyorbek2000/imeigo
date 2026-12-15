import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { APPROVAL_TTL_MS, createApproval, decideApproval, readApproval } from "../src/lib/admin-approval";
import { signSessionToken, verifySessionToken, type SessionPayload } from "../src/lib/auth";
import { POST as loginPost } from "../src/app/api/auth/login/route";

const ADMIN: SessionPayload = { userId: "user_admin_1", email: "admin@imeicheck.uz", name: "Admin", role: "ADMIN", partnerStoreId: null };

/** Runs fn as the production server would (Telegram approval on), on the demo DB. */
async function asProduction<T>(fn: () => Promise<T>): Promise<T> {
  const env = process.env as Record<string, string | undefined>;
  const saved = { NODE_ENV: env.NODE_ENV, AUTH_SECRET: env.AUTH_SECRET, ENABLE_DEMO_FALLBACK: env.ENABLE_DEMO_FALLBACK, TELEGRAM_BOT_TOKEN: env.TELEGRAM_BOT_TOKEN };
  Object.assign(env, { NODE_ENV: "production", AUTH_SECRET: "test-secret", ENABLE_DEMO_FALLBACK: "true", TELEGRAM_BOT_TOKEN: "" });
  try {
    return await fn();
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete env[k];
      else env[k] = v;
    }
  }
}

test("an approved sign-in hands its payload to the browser once", () => {
  const { browserKey, approveKey } = createApproval("web", ADMIN);
  assert.equal(readApproval("web", browserKey).status, "PENDING");
  assert.equal(decideApproval(approveKey, true), "APPROVED");
  assert.equal(decideApproval(approveKey, false), null, "first tap wins");
  assert.deepEqual(readApproval("web", browserKey), { status: "APPROVED", payload: ADMIN });
  assert.equal(readApproval("web", browserKey).status, "EXPIRED", "used up");
});

test("a denied sign-in gives no payload", () => {
  const { browserKey, approveKey } = createApproval("web", ADMIN);
  assert.equal(decideApproval(approveKey, false), "DENIED");
  assert.deepEqual(readApproval("web", browserKey), { status: "DENIED" });
});

test("the Telegram key cannot be polled, and a web request cannot be redeemed as MDM", () => {
  const { browserKey, approveKey } = createApproval("web", ADMIN);
  decideApproval(approveKey, true);
  assert.equal(readApproval("web", approveKey).status, "EXPIRED");
  assert.equal(readApproval("mdm", browserKey).status, "EXPIRED");
  assert.equal(readApproval("web", browserKey).status, "APPROVED", "still redeemable by its own panel");
});

test("a request expires after the TTL", () => {
  const now = Date.now();
  const { browserKey, approveKey } = createApproval("web", ADMIN, now);
  assert.equal(decideApproval(approveKey, true, now + APPROVAL_TTL_MS + 1), null);
  assert.equal(readApproval("web", browserKey, now + APPROVAL_TTL_MS + 1).status, "EXPIRED");
});

test("in production an admin session needs the Telegram approval", async () => {
  await asProduction(async () => {
    assert.equal(await verifySessionToken(await signSessionToken(ADMIN)), null, "password-only admin token refused");
    assert.ok(await verifySessionToken(await signSessionToken(ADMIN, { approved: true })));
  });
});

test("in production the admin password alone gives no session, and fails closed without the bot", async () => {
  await asProduction(async () => {
    const res = await loginPost(
      new NextRequest("http://localhost/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json", "x-real-ip": "10.9.9.9" },
        body: JSON.stringify({ email: "admin@imeicheck.uz", password: "Admin123!" }),
      }),
    );
    assert.equal(res.status, 503);
    assert.equal(res.cookies.get("imei_uz_session"), undefined);
  });
});
