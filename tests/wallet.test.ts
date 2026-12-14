import test from "node:test";
import assert from "node:assert/strict";
import { registerOwnerAccount } from "../src/lib/owner";
import { adminTopUp, chargeForRecord, getWallet, refundCharge } from "../src/lib/wallet";
import { handlePaymeWallet } from "../src/lib/wallet-payme";

process.env.WALLET_CHARGING = "on";

async function newUser(): Promise<string> {
  const phone12 = `99893${String(Math.floor(Math.random() * 10_000_000)).padStart(7, "0")}`;
  const { data } = await registerOwnerAccount({ phone12, name: "Hamyon Test", password: "secret123" });
  assert.ok(data.user);
  return data.user.id;
}

test("a record is charged at the role price and refused without funds", async () => {
  const userId = await newUser();
  assert.deepEqual(await chargeForRecord(userId, "USER", "x"), { error: "INSUFFICIENT_FUNDS", price: 5000, balance: 0 });

  const top = await adminTopUp(userId, 7000, "Admin", null);
  assert.ok("ok" in top && top.ok);
  assert.deepEqual(await chargeForRecord(userId, "USER", "phone"), { charged: 5000 });
  assert.equal("error" in (await chargeForRecord(userId, "USER", "phone 2")), true, "2000 left is below 5000");
  assert.deepEqual(await chargeForRecord(userId, "PARTNER", "store record"), { charged: 2000 });

  await refundCharge(userId, 2000, "back");
  const wallet = await getWallet(userId, "USER");
  assert.equal(wallet.balance, 2000);
  assert.deepEqual(wallet.history.map((h) => h.kind), ["REFUND", "CHARGE", "CHARGE", "TOPUP"]);
  assert.equal(await chargeForRecord(userId, "ADMIN", "free").then((r) => ("charged" in r ? r.charged : -1)), 0);
});

test("Payme top-up credits once and a cancel takes it back only if unspent", async () => {
  const userId = await newUser();
  const id = `pm_${Date.now()}_${Math.random()}`;
  const params = { id, time: Date.now(), amount: 1_000_000, account: { wallet: userId } };

  assert.deepEqual(await handlePaymeWallet("CheckPerformTransaction", params), { result: { allow: true } });
  assert.ok("error" in (await handlePaymeWallet("CheckPerformTransaction", { ...params, account: { wallet: "nobody" } })));
  assert.ok("error" in (await handlePaymeWallet("CheckPerformTransaction", { ...params, amount: 50 })));

  assert.ok("result" in (await handlePaymeWallet("CreateTransaction", params)));
  await handlePaymeWallet("PerformTransaction", { id });
  await handlePaymeWallet("PerformTransaction", { id });
  assert.equal((await getWallet(userId, "USER")).balance, 10_000, "performed twice, credited once");

  await chargeForRecord(userId, "USER", "phone");
  const refused = await handlePaymeWallet("CancelTransaction", { id, reason: 5 });
  assert.ok("error" in refused && refused.error.code === -31007, "5 000 of 10 000 already spent");

  const id2 = `pm2_${Date.now()}`;
  await handlePaymeWallet("CreateTransaction", { ...params, id: id2, amount: 300_000 });
  await handlePaymeWallet("PerformTransaction", { id: id2 });
  const cancelled = await handlePaymeWallet("CancelTransaction", { id: id2, reason: 5 });
  assert.ok("result" in cancelled);
  assert.equal((await getWallet(userId, "USER")).balance, 5_000);

  const statement = await handlePaymeWallet("GetStatement", { from: 0, to: Date.now() + 1000 });
  assert.ok("result" in statement);
});
