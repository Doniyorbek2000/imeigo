import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createPrivateKey, sign, X509Certificate } from "node:crypto";
import { registerOwnerAccount } from "../src/lib/owner";
import { getWallet } from "../src/lib/wallet";
import { AppleJwsError, appleAccountToken, creditAppleTopup, refundAppleTopup, verifyAppleJws, type AppleTransaction } from "../src/lib/wallet-apple";

// Test-only chain (tests/fixtures/apple, made with openssl): same shape and marker OIDs as Apple's, its own root.
const fixture = (name: string) => readFileSync(new URL(`./fixtures/apple/${name}`, import.meta.url), "utf8");
const certs = ["leaf.pem", "int.pem", "root.pem"].map((n) => new X509Certificate(fixture(n)));
const ROOT = certs[2].fingerprint256.replace(/:/g, "");
const leafKey = createPrivateKey(fixture("leaf.key"));

function jws(payload: object, chain = certs): string {
  const header = { alg: "ES256", x5c: chain.map((c) => c.raw.toString("base64")) };
  const head = `${Buffer.from(JSON.stringify(header)).toString("base64url")}.${Buffer.from(JSON.stringify(payload)).toString("base64url")}`;
  const sig = sign("sha256", Buffer.from(head), { key: leafKey, dsaEncoding: "ieee-p1363" }).toString("base64url");
  return `${head}.${sig}`;
}

const randomPhone12 = () => `99894${String(Math.floor(Math.random() * 10_000_000)).padStart(7, "0")}`;
let txCounter = Date.now();

function purchase(userId: string, extra: Partial<AppleTransaction> = {}): AppleTransaction {
  txCounter += 1;
  return {
    transactionId: String(txCounter),
    bundleId: "uz.temdon.imei",
    productId: "uz.temdon.imei.topup.20000",
    type: "Consumable",
    quantity: 1,
    appAccountToken: appleAccountToken(userId),
    environment: "Sandbox",
    ...extra,
  };
}

test("an Apple JWS passes only with the pinned root, an intact chain and a valid signature", () => {
  const payload = { transactionId: "1", productId: "x" };
  assert.deepEqual(verifyAppleJws(jws(payload), ROOT), payload);
  assert.throws(() => verifyAppleJws(jws(payload)), AppleJwsError, "the real Apple root is pinned by default");
  assert.throws(() => verifyAppleJws(jws(payload), ROOT, new Date("2099-01-01")), AppleJwsError, "expired chain");

  const [head, body, sig] = jws(payload).split(".");
  const forged = Buffer.from(JSON.stringify({ ...payload, productId: "uz.temdon.imei.topup.100000" })).toString("base64url");
  assert.throws(() => verifyAppleJws(`${head}.${forged}.${sig}`, ROOT), AppleJwsError, "edited payload");
  assert.throws(() => verifyAppleJws(jws(payload, [certs[0], certs[0], certs[2]]), ROOT), AppleJwsError, "leaf posing as intermediate");
  assert.throws(() => verifyAppleJws(`${head}.${body}`, ROOT), AppleJwsError);
});

test("appleAccountToken is a stable UUID per account", () => {
  assert.match(appleAccountToken("u1"), /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(appleAccountToken("u1"), appleAccountToken("u1"));
  assert.notEqual(appleAccountToken("u1"), appleAccountToken("u2"));
});

test("an App Store top-up credits once, only its own account, and a refund takes it back", async () => {
  const { data } = await registerOwnerAccount({ phone12: randomPhone12(), name: "Apple xaridor", password: "secret123" });
  assert.ok(data.user);
  const userId = data.user.id;
  const tx = purchase(userId);

  const first = await creditAppleTopup(userId, tx);
  assert.deepEqual(first, { ok: true, amount: 20_000, balance: 20_000, duplicate: false });
  assert.deepEqual(await creditAppleTopup(userId, tx), { ok: true, amount: 20_000, balance: null, duplicate: true }, "a retry credits nothing");
  assert.equal((await getWallet(userId, "USER")).balance, 20_000);

  const { data: other } = await registerOwnerAccount({ phone12: randomPhone12(), name: "Boshqa", password: "secret123" });
  assert.ok(other.user);
  assert.deepEqual(await creditAppleTopup(other.user.id, tx), { ok: false, error: "WRONG_ACCOUNT" }, "someone else's receipt");
  assert.deepEqual(await creditAppleTopup(userId, purchase(other.user.id)), { ok: false, error: "WRONG_ACCOUNT" });
  assert.deepEqual(await creditAppleTopup(userId, purchase(userId, { productId: "uz.temdon.imei.other" })), { ok: false, error: "BAD_TRANSACTION" });
  assert.deepEqual(await creditAppleTopup(userId, purchase(userId, { bundleId: "com.other" })), { ok: false, error: "BAD_TRANSACTION" });
  assert.deepEqual(await creditAppleTopup(userId, purchase(userId, { revocationDate: Date.now() })), { ok: false, error: "BAD_TRANSACTION" });

  assert.equal(await refundAppleTopup(tx.transactionId), 20_000);
  assert.equal(await refundAppleTopup(tx.transactionId), 0, "a second refund notice takes nothing");
  assert.equal(await refundAppleTopup("999"), null);
  assert.equal((await getWallet(userId, "USER")).balance, 0);
});
