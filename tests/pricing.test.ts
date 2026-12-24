import test from "node:test";
import assert from "node:assert/strict";
import { buildValidImei } from "../src/lib/luhn";
import { addOwnedPhone, deleteOwnedPhonePaid, listOwnedPhones, registerOwnerAccount, reportOwnedPhone } from "../src/lib/owner";
import { confirmTransfer, startTransfer } from "../src/lib/transfer";
import { applyWalletChange, chargeForRecord, recordPrice, walletOwner } from "../src/lib/wallet";

// User's pricing (2026-12-24): saving, removing and re-registering a phone cost 2000 so'm for everyone; checks are free.
const randomImei = () => buildValidImei(`35891246${String(Math.floor(Math.random() * 1_000_000)).padStart(6, "0")}`);
const randomPhone12 = () => `99893${String(Math.floor(Math.random() * 10_000_000)).padStart(7, "0")}`;

async function account(name: string, balance = 0) {
  const { data } = await registerOwnerAccount({ phone12: randomPhone12(), name, password: "secret123" });
  assert.ok(data.user);
  if (balance > 0) await applyWalletChange({ userId: data.user.id, amount: balance, kind: "TOPUP", note: "test", createdBy: null });
  return data.user.id;
}

async function ownedBy(userId: string) {
  const { data } = await addOwnedPhone({ userId, imei: randomImei(), imei2: null, serialNumber: null, label: null, backupPhone: "998901234567" });
  assert.ok("phone" in data, JSON.stringify(data));
  return data.phone;
}

const balanceOf = async (userId: string) => (await walletOwner(userId))?.balance;

function chargingOn(t: { after: (fn: () => void) => void }) {
  const prev = process.env.WALLET_CHARGING;
  t.after(() => {
    process.env.WALLET_CHARGING = prev;
  });
  process.env.WALLET_CHARGING = "on";
}

test("a person and a store pay the same 2000 so'm; admins and charging-off are free", (t) => {
  chargingOn(t);
  assert.equal(recordPrice("USER"), 2000);
  assert.equal(recordPrice("PARTNER"), 2000);
  assert.equal(recordPrice("ADMIN"), 0);
  process.env.WALLET_CHARGING = "";
  assert.equal(recordPrice("USER"), 0);
});

test("saving a phone takes 2000 from the wallet and is refused without funds", async (t) => {
  chargingOn(t);
  const user = await account("Saqlovchi", 3000);
  assert.deepEqual(await chargeForRecord(user, "USER", "Telefon"), { charged: 2000 });
  assert.equal(await balanceOf(user), 1000);
  assert.deepEqual(await chargeForRecord(user, "USER", "Telefon"), { error: "INSUFFICIENT_FUNDS", price: 2000, balance: 1000 });
  assert.equal(await balanceOf(user), 1000, "a refused charge takes nothing");
});

test("removing a phone costs 2000; without funds or with an open report nothing is removed or kept", async (t) => {
  chargingOn(t);
  const user = await account("O'chiruvchi", 2000);
  const phone = await ownedBy(user);
  const reported = await ownedBy(user);
  await reportOwnedPhone({ phone: reported, ownerPhone: "+998901234567", userId: user, status: "STOLEN", description: "Bozorda o'g'irlab ketishdi, Chorsu.", caseNumber: null });

  assert.equal(await deleteOwnedPhonePaid(user, "USER", reported.id), "REPORT_OPEN");
  assert.equal(await balanceOf(user), 2000, "a refused removal is refunded");

  assert.equal(await deleteOwnedPhonePaid(user, "USER", phone.id), "DELETED");
  assert.equal(await balanceOf(user), 0);
  assert.equal((await listOwnedPhones(user)).data.some((p) => p.id === phone.id), false);

  const another = await ownedBy(user);
  assert.deepEqual(await deleteOwnedPhonePaid(user, "USER", another.id), { error: "INSUFFICIENT_FUNDS", price: 2000, balance: 0 });
  assert.equal((await listOwnedPhones(user)).data.some((p) => p.id === another.id), true, "kept when unpaid");
  assert.equal(await deleteOwnedPhonePaid(user, "USER", "no-such-phone"), "NOT_FOUND");
});

test("a person re-registering a bought phone to themselves pays 2000", async (t) => {
  chargingOn(t);
  const seller = await account("Sotuvchi");
  const buyer = await account("Xaridor", 2500);
  const phone = await ownedBy(seller);
  const started = await startTransfer(buyer, phone.imei);
  assert.ok("code" in started, JSON.stringify(started));
  const done = await confirmTransfer({ userId: buyer, role: "USER" }, phone.imei, started.code);
  assert.ok("phoneId" in done && done.price === 2000, JSON.stringify(done));
  assert.equal(await balanceOf(buyer), 500);
});
