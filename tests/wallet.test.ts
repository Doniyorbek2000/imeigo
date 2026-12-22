import test from "node:test";
import assert from "node:assert/strict";
import { registerOwnerAccount } from "../src/lib/owner";
import { prisma } from "../src/lib/prisma";
import { withDb } from "../src/lib/store";
import { adminTopUp, chargeForRecord, getWallet, refundCharge } from "../src/lib/wallet";
import { clickSign, handleClickWallet, type ClickFields } from "../src/lib/wallet-click";
import { handlePaymeWallet, ipInNetworks } from "../src/lib/wallet-payme";
import { getPaymentsReport, tashkentDayStart } from "../src/lib/payments-report";

process.env.WALLET_CHARGING = "on";
process.env.CLICK_WALLET_SERVICE_ID = "1234";
process.env.CLICK_WALLET_MERCHANT_ID = "5678";
process.env.CLICK_WALLET_SECRET_KEY = "click-test-secret";

let clickSeq = Math.floor(Math.random() * 1e9);

/** A Click call signed the way Click signs it. */
function clickCall(fields: Partial<ClickFields> & { action: string }, sign = true): ClickFields {
  const f: ClickFields = {
    service_id: "1234",
    click_paydoc_id: "77",
    sign_time: "2026-12-14 10:00:00",
    error: "0",
    error_note: "Success",
    ...fields,
  } as ClickFields;
  return { ...f, sign_string: sign ? clickSign(f, "click-test-secret") : "0".repeat(32) };
}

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
  const params = { id, time: Date.now(), amount: 1_000_000, account: { order_id: `imego-${userId}` } };

  assert.deepEqual(await handlePaymeWallet("CheckPerformTransaction", params), { result: { allow: true } });
  assert.ok("error" in (await handlePaymeWallet("CheckPerformTransaction", { ...params, account: { order_id: "imego-nobody" } })));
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

  const noId = await handlePaymeWallet("CreateTransaction", { ...params, id: "" });
  assert.ok("error" in noId && noId.error.code === -32600);
  const unknown = await handlePaymeWallet("Nope", {});
  assert.ok("error" in unknown && unknown.error.code === -32601 && unknown.error.message.ru.length > 0);
});

test("Payme Perform for an account deleted after Create is refused, not retried forever", async () => {
  const userId = await newUser();
  const id = `pm_gone_${Date.now()}`;
  await handlePaymeWallet("CreateTransaction", { id, time: Date.now(), amount: 1_000_000, account: { order_id: `imego-${userId}` } });
  await withDb(
    async () => void (await prisma.user.delete({ where: { id: userId } })),
    (db) => {
      db.users = db.users.filter((u) => u.id !== userId);
      return { result: undefined, dirty: true };
    },
  );
  const out = await handlePaymeWallet("PerformTransaction", { id });
  assert.ok("error" in out && out.error.code === -31008);
});

test("Payme caller networks: CIDR, bare address, IPv4-mapped IPv6", () => {
  assert.equal(ipInNetworks("185.234.113.1", "185.234.113.0/28"), true);
  assert.equal(ipInNetworks("185.234.113.15", "185.234.113.0/28"), true);
  assert.equal(ipInNetworks("185.234.113.16", "185.234.113.0/28"), false);
  assert.equal(ipInNetworks("::ffff:185.234.113.7", "185.234.113.0/28"), true);
  assert.equal(ipInNetworks("10.0.0.5", "1.1.1.1, 10.0.0.5"), true);
  assert.equal(ipInNetworks("unknown", "185.234.113.0/28"), false);
});

test("Click Prepare/Complete credits once, checks sign, amount and cancels", async () => {
  const userId = await newUser();
  const id = String(++clickSeq);
  const prepare = clickCall({ click_trans_id: id, merchant_trans_id: userId, amount: "15000", action: "0" });

  assert.equal((await handleClickWallet({ ...prepare, sign_string: "0".repeat(32) })).error, -1, "bad signature");
  assert.equal((await handleClickWallet(clickCall({ click_trans_id: id, merchant_trans_id: "nobody", amount: "15000", action: "0" }))).error, -5);
  assert.equal((await handleClickWallet(clickCall({ click_trans_id: String(++clickSeq), merchant_trans_id: userId, amount: "500", action: "0" }))).error, -2);
  assert.equal((await handleClickWallet(clickCall({ click_trans_id: id, merchant_trans_id: userId, amount: "15000", action: "7" }))).error, -3);

  const prepared = await handleClickWallet(prepare);
  assert.equal(prepared.error, 0);
  assert.equal(prepared.merchant_prepare_id, Number(id));
  assert.equal((await handleClickWallet(prepare)).error, 0, "a retried Prepare is answered the same way");

  const complete = clickCall({ click_trans_id: id, merchant_trans_id: userId, merchant_prepare_id: id, amount: "15000", action: "1" });
  assert.equal((await handleClickWallet(clickCall({ click_trans_id: id, merchant_trans_id: userId, merchant_prepare_id: id, amount: "16000", action: "1" }))).error, -2);
  assert.equal((await handleClickWallet(clickCall({ click_trans_id: id, merchant_trans_id: userId, merchant_prepare_id: "1", amount: "15000", action: "1" }))).error, -6);
  const done = await handleClickWallet(complete);
  assert.equal(done.error, 0);
  assert.equal(done.merchant_confirm_id, Number(id));
  assert.equal((await handleClickWallet(complete)).error, -4, "second Complete: already paid");
  assert.equal((await getWallet(userId, "USER")).balance, 15_000, "credited once");

  // A payment Click reports as failed is cancelled and never credited.
  const id2 = String(++clickSeq);
  await handleClickWallet(clickCall({ click_trans_id: id2, merchant_trans_id: userId, amount: "3000", action: "0" }));
  const failed = await handleClickWallet(clickCall({ click_trans_id: id2, merchant_trans_id: userId, merchant_prepare_id: id2, amount: "3000", action: "1", error: "-5017" }));
  assert.equal(failed.error, -9);
  assert.equal((await handleClickWallet(clickCall({ click_trans_id: id2, merchant_trans_id: userId, merchant_prepare_id: id2, amount: "3000", action: "1" }))).error, -9);
  assert.equal((await getWallet(userId, "USER")).balance, 15_000);

  const report = await getPaymentsReport();
  const rows = report.rows.filter((r) => r.userId === userId);
  assert.deepEqual(rows.map((r) => r.status).sort(), ["CANCELLED", "PAID"]);
  assert.ok(report.month.click >= 15_000);
});

test("Tashkent day starts at 19:00 UTC the evening before", () => {
  assert.equal(new Date(tashkentDayStart(Date.UTC(2026, 11, 14, 3, 0))).toISOString(), "2026-12-13T19:00:00.000Z");
  assert.equal(new Date(tashkentDayStart(Date.UTC(2026, 11, 14, 20, 0))).toISOString(), "2026-12-14T19:00:00.000Z");
});
