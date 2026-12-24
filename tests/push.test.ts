import { test } from "node:test";
import assert from "node:assert/strict";
import { createVerify, generateKeyPairSync } from "node:crypto";
import { resetPushAuth, sendPushes, signedAssertion } from "../src/lib/push";

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const sa = {
  project_id: "imego-test",
  client_email: "push@imego-test.iam.gserviceaccount.com",
  private_key: privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
};

test("the Google assertion is an RS256 JWT signed with the service-account key", () => {
  const [header, claims, signature] = signedAssertion(sa, 1_000).split(".");
  const ok = createVerify("RSA-SHA256").update(`${header}.${claims}`).verify(publicKey, signature, "base64url");
  assert.equal(ok, true);
  const body = JSON.parse(Buffer.from(claims, "base64url").toString()) as Record<string, unknown>;
  assert.deepEqual(body, {
    iss: sa.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: 1_000,
    exp: 4_600,
  });
});

test("sendPushes sends one FCM message per token and returns only the dead ones", async (t) => {
  process.env.FIREBASE_SERVICE_ACCOUNT_B64 = Buffer.from(JSON.stringify(sa)).toString("base64");
  resetPushAuth();
  const sent: { url: string; body: string; auth?: string }[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    const headers = init.headers as Record<string, string>;
    sent.push({ url, body: String(init.body), auth: headers.Authorization });
    if (url.includes("oauth2")) return Response.json({ access_token: "ya29.test", expires_in: 3600 });
    const token = (JSON.parse(String(init.body)) as { message: { token: string } }).message.token;
    if (token === "gone-token-000000000000") return new Response('{"error":{"details":[{"errorCode":"UNREGISTERED"}]}}', { status: 404 });
    if (token === "flaky-token-00000000000") return new Response("{}", { status: 503 });
    return Response.json({ name: "projects/imego-test/messages/1" });
  });
  t.after(() => delete process.env.FIREBASE_SERVICE_ACCOUNT_B64);

  const dead = await sendPushes(["live-token-000000000000", "gone-token-000000000000", "flaky-token-00000000000"], "📢 Telefoningiz topildi");

  assert.deepEqual(dead, ["gone-token-000000000000"]); // a 503 is retried next time, not deleted
  const fcm = sent.filter((s) => s.url.includes("fcm.googleapis.com"));
  assert.equal(fcm.length, 3);
  assert.equal(fcm[0].url, "https://fcm.googleapis.com/v1/projects/imego-test/messages:send");
  assert.equal(fcm[0].auth, "Bearer ya29.test");
  const message = (JSON.parse(fcm[0].body) as { message: Record<string, unknown> }).message;
  assert.deepEqual(message.notification, { title: "IMEGO", body: "📢 Telefoningiz topildi" });
  assert.equal(sent.filter((s) => s.url.includes("oauth2")).length, 1); // one Google token for the batch
});

test("without the server key no request is made", async (t) => {
  delete process.env.FIREBASE_SERVICE_ACCOUNT_B64;
  const fetchMock = t.mock.method(globalThis, "fetch", async () => Response.json({}));
  assert.deepEqual(await sendPushes(["live-token-000000000000"], "x"), []);
  assert.equal(fetchMock.mock.callCount(), 0);
});
