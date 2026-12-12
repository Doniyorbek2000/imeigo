import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { claimTokenOnce, signInFromWeb, signWebSsoToken, verifyWebSsoToken, type WebSsoPayload } from "../src/lib/web-sso";
import { authenticateMdmUser, getStoreById } from "../src/lib/store";
import { GET as ssoGet } from "../src/app/api/auth/sso/route";

const SECRET = "k".repeat(40);
const now = () => Math.floor(Date.now() / 1000);
const rand = () => Math.random().toString(36).slice(2, 10);

function payload(over: Partial<WebSsoPayload> = {}): WebSsoPayload {
  const id = rand();
  return {
    sub: `web-${id}`,
    email: `sso-${id}@store.uz`,
    storeName: `SSO Store ${id}`,
    ownerName: "Ali Valiyev",
    phone: "+998901234567",
    city: "Toshkent",
    verified: false,
    exp: now() + 60,
    ...over,
  };
}

test("token: valid passes; tampered, wrong-secret, expired and malformed fail", () => {
  const p = payload();
  const token = signWebSsoToken(p, SECRET);
  assert.equal(verifyWebSsoToken(token, SECRET)?.sub, p.sub);
  assert.equal(verifyWebSsoToken(token, "x".repeat(40)), null);
  assert.equal(verifyWebSsoToken(token, ""), null, "no secret configured = SSO off");
  const [b64, sig] = token.split(".");
  const forged = Buffer.from(JSON.stringify({ ...p, sub: "victim" })).toString("base64url");
  assert.equal(verifyWebSsoToken(`${forged}.${sig}`, SECRET), null);
  assert.equal(verifyWebSsoToken(`${b64}.${sig}.x`, SECRET), null);
  assert.equal(verifyWebSsoToken(signWebSsoToken({ ...p, exp: now() - 1 }, SECRET), SECRET), null);
});

test("a token is accepted once", () => {
  const t = signWebSsoToken(payload(), SECRET);
  assert.equal(claimTokenOnce(t, now() + 60), true);
  assert.equal(claimTokenOnce(t, now() + 60), false);
});

test("first sign-in creates a linked store that follows web verification", async () => {
  const p = payload();
  const first = await signInFromWeb(p, null);
  assert.ok(first.ok);
  assert.equal(first.session.role, "STORE_ADMIN");
  assert.equal((await getStoreById(first.session.storeId!))?.isVerified, false);

  const again = await signInFromWeb({ ...p, verified: true, email: "changed@store.uz" }, null);
  assert.ok(again.ok);
  assert.equal(again.session.userId, first.session.userId, "same web user = same MDM login");
  assert.equal((await getStoreById(first.session.storeId!))?.isVerified, true);
});

test("an existing MDM login with the same email is never taken over", async () => {
  // Seeded demo store admin (tests run on the demo DB).
  const owner = await authenticateMdmUser("malika@nasiyaguard.uz", "Store123!");
  assert.ok(owner);
  const p = payload({ email: "malika@nasiyaguard.uz" });
  assert.deepEqual(await signInFromWeb(p, null), { ok: false, code: "LOGIN_TO_LINK" });

  const stranger = { userId: "someone-else", email: "x@y.uz", role: "STORE_ADMIN" as const, storeId: null };
  assert.deepEqual(await signInFromWeb(p, stranger), { ok: false, code: "LOGIN_TO_LINK" });

  const self = { userId: owner.user.id, email: owner.user.email, role: "STORE_ADMIN" as const, storeId: owner.user.storeId };
  const linked = await signInFromWeb(p, self);
  assert.ok(linked.ok);
  assert.equal(linked.session.userId, owner.user.id, "owner signed in here links their own login");
});

test("super admin email can't be reached through SSO", async () => {
  const p = payload({ email: "superadmin@nasiyaguard.uz" });
  const res = await signInFromWeb(p, null);
  assert.equal(res.ok, false);
});

test("route: bad token redirects without a session cookie; good token signs in", async () => {
  const prev = process.env.MDM_BOT_SECRET;
  process.env.MDM_BOT_SECRET = SECRET;
  try {
    const get = (t: string) => ssoGet(new NextRequest(`http://localhost/mdm/api/auth/sso?t=${encodeURIComponent(t)}`));
    const bad = await get("nope");
    assert.equal(bad.status, 303);
    assert.match(bad.headers.get("location") ?? "", /sso=expired/);
    assert.equal(bad.headers.get("set-cookie"), null);

    const token = signWebSsoToken(payload(), SECRET);
    const ok = await get(token);
    assert.equal(ok.status, 303);
    assert.match(ok.headers.get("location") ?? "", /\/dashboard$/);
    assert.match(ok.headers.get("set-cookie") ?? "", /nasiyaguard_session=/);

    const replay = await get(token);
    assert.match(replay.headers.get("location") ?? "", /sso=expired/, "replayed URL is refused");
  } finally {
    process.env.MDM_BOT_SECRET = prev;
  }
});
