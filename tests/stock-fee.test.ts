import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { POST } from "../src/app/api/internal/stock/route";
import { buildValidImei } from "../src/lib/luhn";
import { listOwnedPhones, registerOwnerAccount } from "../src/lib/owner";
import { createImeiReport } from "../src/lib/store";
import { startHandover, startRelease } from "../src/lib/transfer";
import { adminTopUp, walletOwner } from "../src/lib/wallet";

process.env.WALLET_CHARGING = "on";
process.env.MDM_BOT_SECRET = "stock-test-secret";

const randomImei = () => buildValidImei(`35891245${String(Math.floor(Math.random() * 1_000_000)).padStart(6, "0")}`);
const randomPhone12 = () => `99891${String(Math.floor(Math.random() * 10_000_000)).padStart(7, "0")}`;

async function account(name: string, balance = 0) {
  const { data } = await registerOwnerAccount({ phone12: randomPhone12(), name, password: "secret123" });
  assert.ok(data.user);
  if (balance) await adminTopUp(data.user.id, balance, "Admin", null);
  return data.user.id;
}
const balanceOf = async (id: string) => (await walletOwner(id))?.balance;

async function call(body: object, secret = "stock-test-secret") {
  const res = await POST(new NextRequest("http://localhost/api/internal/stock", { method: "POST", headers: { "x-bot-secret": secret }, body: JSON.stringify(body) }));
  return { status: res.status, data: (await res.json()) as Record<string, unknown> };
}

test("only NasiyaGuard may call it", async () => {
  assert.equal((await call({ action: "check", imeis: [] }, "wrong")).status, 403);
});

test("a phone leaving the stock is charged once per ref and given back once", async () => {
  const store = await account("Do'kon", 5000);
  const charge = (ref: string) => call({ action: "charge", webUserId: store, ref, note: "x" });
  assert.deepEqual((await charge("sale:1a")).data, { charged: 2000 });
  assert.deepEqual((await charge("sale:1a")).data, { charged: 2000 }, "a repeated request is the same charge");
  assert.equal(await balanceOf(store), 3000);

  const refund = () => call({ action: "refund", webUserId: store, ref: "sale:1a" });
  assert.deepEqual([(await refund()).data.refunded, (await refund()).data.refunded], [2000, 0]);
  assert.equal(await balanceOf(store), 5000);

  await charge("sale:1b");
  await charge("sale:1c");
  assert.deepEqual(await charge("sale:1d"), { status: 409, data: { error: "INSUFFICIENT_FUNDS", price: 2000, balance: 1000 } });
  assert.equal((await call({ action: "refund", webUserId: await account("Boshqa"), ref: "sale:1b" })).data.refunded, 0, "another store cannot take it");
  assert.deepEqual((await call({ action: "charge", webUserId: "nobody", ref: "r", note: "" })).data, { error: "NO_ACCOUNT" });
});

test("taking a phone in shows its flag, without who reported it", async () => {
  const [clean, stolen] = [randomImei(), randomImei()];
  await createImeiReport({
    imei: stolen, tac: stolen.slice(0, 8), brand: "", model: "", status: "STOLEN", moderationStatus: "APPROVED", sourceType: "COMMUNITY",
    storeName: null, contactInfo: "+998901112233", description: null, proofUrl: null, contractNumber: null,
  });
  const { data } = await call({ action: "check", imeis: [clean, stolen, "123"] });
  const phones = data.phones as { imei: string; flag: string | null }[];
  assert.deepEqual(phones.map((p) => [p.imei, p.flag]), [[clean, null], [stolen, "STOLEN"]]);
  assert.ok(!JSON.stringify(data).includes("901112233"));
});

test("a sale registered to the buyer costs one fee; the return needs the buyer's code to take the phone back", async () => {
  const store = await account("Do'kon", 4000);
  const buyer = { phone12: randomPhone12(), name: "Bobur Karimov" };
  const imei = randomImei();
  const started = await startHandover(store, imei, buyer.phone12);
  assert.ok("code" in started);
  const confirm = { action: "handover-confirm", webUserId: store, ref: "sale:2a", imei, phone: `+${buyer.phone12}`, name: buyer.name };
  assert.equal((await call({ ...confirm, code: started.code === "0000" ? "1111" : "0000" })).data.error, "INVALID_CODE");
  const sold = await call({ ...confirm, code: started.code });
  assert.equal(sold.status, 200, JSON.stringify(sold.data));
  assert.ok(!String(sold.data.buyer).includes("Karimov"), "the store keeps only a masked buyer");
  assert.equal(await balanceOf(store), 2000);

  const release = (code: string) => call({ action: "release", webUserId: store, ref: "sale:2a", imei, code });
  assert.deepEqual((await release("")).data, { isFree: false, refunded: 0 });
  // Another store has no say over this buyer's phone.
  assert.deepEqual(await startRelease(await account("Begona"), imei), { error: "NOT_OWNED" });
  const back = await startRelease(store, imei, Date.now() + 61_000);
  assert.ok("code" in back, JSON.stringify(back));
  assert.equal((await release(back.code === "0000" ? "1111" : "0000")).data.error, "INVALID_CODE");
  assert.deepEqual((await release(back.code)).data, { isFree: true, refunded: 2000 });
  assert.equal(await balanceOf(store), 4000);
  const { data: again } = await registerOwnerAccount({ phone12: buyer.phone12, name: "x", password: "secret123" });
  assert.equal("error" in again && again.error, "PHONE_EXISTS", "the buyer keeps the account");
  assert.ok("code" in (await startHandover(store, imei, randomPhone12())), "the phone can be sold to someone else");
  assert.equal((await listOwnedPhones(store)).data.length, 0);
});
