import test, { after, beforeEach, mock } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { NextRequest } from "next/server";

Object.assign(process.env, { ENABLE_DEMO_FALLBACK: "false", INSTAGRAM_APP_ID: "app1", INSTAGRAM_APP_SECRET: "s3cret", INSTAGRAM_VERIFY_TOKEN: "verify-me", MDM_BOT_SECRET: "", NEXT_PUBLIC_SERVER_URL: "https://x.test/mdm" });

import { MDM_SESSION_COOKIE, signMdmJwt } from "../../src/lib/auth";
import { connectAccount, disconnectAccount, inboxState, openThread, openToken, refreshInstagramTokens, reply } from "../../src/lib/instagram";
import { prisma } from "../../src/lib/prisma";
import { GET as callback } from "../../src/app/api/instagram/callback/route";
import { GET as connect } from "../../src/app/api/instagram/connect/route";
import { GET as verify, POST as webhook } from "../../src/app/api/webhooks/instagram/route";

after(() => prisma.$disconnect());

// A stand-in for Instagram: answers by address and keeps what it was asked.
let calls: { url: URL; init?: RequestInit }[] = [];
let sendResult: () => Response = () => Response.json({ recipient_id: "c", message_id: "sent-1" });
let account = { user_id: "", username: "shop" };
beforeEach(() => {
  calls = [];
});
mock.method(globalThis, "fetch", async (input: string, init?: RequestInit) => {
  const url = new URL(input);
  calls.push({ url, init });
  if (url.pathname === "/oauth/access_token") return Response.json({ data: [{ access_token: "short", user_id: "app-scoped" }] });
  if (url.pathname === "/access_token") return Response.json({ access_token: "long", expires_in: 5_183_944 });
  if (url.pathname === "/refresh_access_token") return Response.json({ access_token: "longer", expires_in: 5_183_944 });
  if (url.pathname.endsWith("/me")) return Response.json({ data: [account] });
  if (url.pathname.endsWith("/subscribed_apps")) return Response.json({ success: true });
  if (url.pathname.endsWith("/messages")) return sendResult();
  return Response.json({ name: "Nilufar", username: "nilu" });
});

let n = 0;
async function newStore() {
  const store = await prisma.store.create({ data: { name: `Ig${++n}`, ownerName: "O", phone: "+998900000000", isVerified: true } });
  const owner = await prisma.user.create({ data: { email: `ig${n}@t.uz`, passwordHash: "x", role: "STORE_ADMIN", storeId: store.id } });
  return { store, owner };
}
async function connected() {
  const made = await newStore();
  account = { user_id: `ig-${n}`, username: `shop${n}` };
  await connectAccount(made.store.id, "code", "https://x.test/cb");
  return { ...made, ig: account.user_id };
}
const event = (ig: string, mid: string, text: string, over: { at?: number; isOut?: boolean; extra?: object } = {}) => ({
  sender: { id: over.isOut ? ig : "c1" }, recipient: { id: over.isOut ? "c1" : ig }, timestamp: over.at ?? Date.now(),
  message: { mid, text, ...(over.isOut ? { is_echo: true } : {}), ...over.extra },
});
function deliver(ig: string, events: object[], secret = "s3cret") {
  const body = JSON.stringify({ object: "instagram", entry: [{ id: ig, time: 1, messaging: events }] });
  const signature = `sha256=${crypto.createHmac("sha256", secret).update(body).digest("hex")}`;
  return webhook(new NextRequest("http://localhost/x", { method: "POST", headers: { "x-hub-signature-256": signature }, body })).then((r) => r.status);
}

test("the webhook address answers only Meta", async () => {
  const ask = (token: string) => verify(new NextRequest(`http://localhost/x?hub.mode=subscribe&hub.verify_token=${token}&hub.challenge=42`));
  assert.equal(await (await ask("verify-me")).text(), "42");
  assert.equal((await ask("other")).status, 403);
  assert.equal(await deliver("nobody", [], "wrong"), 403);
  assert.equal(await deliver("nobody", [event("nobody", "m", "x")]), 200, "an account we do not know is ignored");
});

test("an account is connected through its own owner's browser only and its token is not stored in the clear", async () => {
  const { store, owner } = await newStore();
  const stranger = await newStore();
  const as = async (user: typeof owner, handler: (r: NextRequest) => Promise<Response>, url: string) => {
    const token = await signMdmJwt({ userId: user.id, email: user.email, role: user.role, storeId: user.storeId });
    return handler(new NextRequest(url, { headers: { cookie: `${MDM_SESSION_COOKIE}=${token}` } }));
  };
  const go = new URL((await as(owner, connect, "http://localhost/x")).headers.get("location")!);
  assert.deepEqual([go.origin, go.searchParams.get("redirect_uri")], ["https://www.instagram.com", "https://x.test/mdm/api/instagram/callback"]);
  const back = `http://localhost/x?code=abc&state=${go.searchParams.get("state")}`;
  account = { user_id: "ig-owner", username: "shop" };
  assert.match((await as(stranger.owner, callback, back)).headers.get("location")!, /instagram=error/);
  assert.equal(calls.length, 0);
  assert.match((await as(owner, callback, back)).headers.get("location")!, /instagram=ok/);
  const saved = await prisma.instagramAccount.findUniqueOrThrow({ where: { storeId: store.id } });
  assert.equal(saved.igUserId, "ig-owner");
  assert.ok(!saved.token.includes("long"));
  assert.equal(openToken(saved.token), "long");
  await assert.rejects(connectAccount(stranger.store.id, "code", "u"), /boshqa do'konga/);
  account = { user_id: "ig-second", username: "x" };
  await assert.rejects(connectAccount(store.id, "code", "u"), /uzing/);
});

test("repeated and out-of-order calls store each message once", async () => {
  const { store, ig } = await connected();
  const now = Date.now();
  const batch = [event(ig, `${ig}-2`, "ikkinchi", { at: now }), event(ig, `${ig}-1`, "birinchi", { at: now - 5000 })];
  assert.deepEqual(await Promise.all([deliver(ig, batch), deliver(ig, batch), deliver(ig, batch)]), [200, 200, 200]);
  let { threads } = await inboxState(store.id);
  assert.deepEqual([threads.length, threads[0].unread, threads[0].lastText, threads[0].name], [1, 2, "ikkinchi", "Nilufar"]);
  assert.deepEqual((await openThread(store.id, threads[0].id)).messages.map((m) => m.text), ["birinchi", "ikkinchi"]);
  await deliver(ig, [event(ig, `${ig}-3`, "", { extra: { text: undefined, attachments: [{ type: "image" }] } })]);
  await deliver(ig, [event(ig, `${ig}-1`, "", { extra: { is_deleted: true } })]);
  await deliver(ig, [event(ig, `${ig}-4`, "ilovadan javob", { isOut: true })]);
  ({ threads } = await inboxState(store.id));
  assert.equal(threads[0].unread, 0, "answered in the Instagram app");
  assert.match((await openThread(store.id, threads[0].id)).messages.map((m) => m.text).join("|"), /^Xabar o'chirilgan\|ikkinchi\|\[Rasm.*\|ilovadan javob$/);
});

test("replies go only to own conversations, within 24 hours, and are not doubled by the echo", async () => {
  const { store, ig } = await connected();
  const other = await connected();
  await deliver(ig, [event(ig, `${ig}-in`, "Narxi?")]);
  const { id } = (await inboxState(store.id)).threads[0];
  await assert.rejects(reply(other.store.id, id, "x", "O"), /topilmadi/);
  await assert.rejects(openThread(other.store.id, id), /topilmadi/);
  await assert.rejects(reply(store.id, id, "ў".repeat(501), "O"), /uzun/);
  await assert.rejects(reply(store.id, id, "x", "O", Date.now() + 25 * 3_600_000), /24 soat/);

  const mid = `${ig}-out`;
  sendResult = () => Response.json({ message_id: mid });
  await deliver(ig, [event(ig, mid, "2 mln", { isOut: true })]);
  await reply(store.id, id, "2 mln", "Jasur");
  await deliver(ig, [event(ig, mid, "2 mln", { isOut: true })]);
  const out = (await openThread(store.id, id)).messages.filter((m) => m.isOut);
  assert.deepEqual(out.map((m) => m.author), ["Jasur"]);
  const sent = calls.find((c) => c.url.pathname.endsWith("/messages"))!;
  assert.deepEqual([sent.url.pathname, JSON.parse(String(sent.init?.body))], [`/v27.0/${ig}/messages`, { recipient: { id: "c1" }, message: { text: "2 mln" } }]);
  assert.equal(new Headers(sent.init?.headers).get("authorization"), "Bearer long");

  sendResult = () => Response.json({ error: { message: "expired", code: 190 } }, { status: 401 });
  await assert.rejects(reply(store.id, id, "x", "O"), /qayta ulang/);
});

test("a token is renewed before it runs out, and disconnecting forgets everything", async () => {
  const { store, ig } = await connected();
  await deliver(ig, [event(ig, `${ig}-in`, "Salom")]);
  const where = { storeId: store.id };
  const now = Date.now();
  await refreshInstagramTokens(now);
  assert.equal(calls.filter((c) => c.url.pathname === "/refresh_access_token").length, 0, "too early");
  await refreshInstagramTokens(now + 45 * 86_400_000);
  const renewed = await prisma.instagramAccount.findUniqueOrThrow({ where });
  assert.equal(openToken(renewed.token), "longer");
  assert.ok(renewed.tokenExpiresAt.getTime() > now + 100 * 86_400_000);
  await disconnectAccount(store.id);
  assert.equal(await prisma.instagramMessage.count({ where: { id: `${ig}-in` } }), 0);
});
