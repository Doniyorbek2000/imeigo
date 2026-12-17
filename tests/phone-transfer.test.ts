import test from "node:test";
import assert from "node:assert/strict";
import { buildValidImei } from "../src/lib/luhn";
import { addOwnedPhone, listOwnedPhones, registerOwnerAccount, reportOwnedPhone } from "../src/lib/owner";
import { confirmTransfer, startTransfer } from "../src/lib/transfer";
import { applyWalletChange, walletOwner } from "../src/lib/wallet";

const randomImei = () => buildValidImei(`35891245${String(Math.floor(Math.random() * 1_000_000)).padStart(6, "0")}`);
const randomPhone12 = () => `99891${String(Math.floor(Math.random() * 10_000_000)).padStart(7, "0")}`;

async function account(name: string) {
  const { data } = await registerOwnerAccount({ phone12: randomPhone12(), name, password: "secret123" });
  assert.ok(data.user);
  return data.user.id;
}

async function ownedBy(userId: string, imei = randomImei()) {
  const { data } = await addOwnedPhone({ userId, imei, imei2: null, serialNumber: null, label: "Eski egasining nomi", backupPhone: "998901234567" });
  assert.ok("phone" in data, JSON.stringify(data));
  return data.phone;
}

async function codeFor(buyerId: string, imei: string) {
  const started = await startTransfer(buyerId, imei);
  assert.ok("code" in started, JSON.stringify(started));
  return started.code;
}

test("a phone saved by someone else cannot be added again; it moves only with the old owner's code", async () => {
  const seller = await account("Ali Valiyev");
  const buyer = await account("Bobur Karimov");
  const phone = await ownedBy(seller);

  const { data: plainAdd } = await addOwnedPhone({ userId: buyer, imei: phone.imei, imei2: null, serialNumber: null, label: null });
  assert.deepEqual(plainAdd, { error: "OWNED_BY_OTHER" });

  const code = await codeFor(buyer, phone.imei);
  const wrong = code === "0000" ? "1111" : "0000";
  assert.deepEqual(await confirmTransfer({ userId: buyer, role: "USER" }, phone.imei, wrong), { error: "INVALID_CODE" });
  const done = await confirmTransfer({ userId: buyer, role: "USER" }, phone.imei, code);
  assert.ok("phoneId" in done, JSON.stringify(done));

  assert.equal((await listOwnedPhones(seller)).data.length, 0, "gone from the seller's list");
  const [moved] = (await listOwnedPhones(buyer)).data;
  assert.equal(moved.imei, phone.imei);
  assert.deepEqual(moved.previousOwners, ["Ali Valiyev"], "only the old owner's name is kept");
  assert.equal(moved.label, null, "the seller's label and numbers do not travel with the phone");
  assert.equal(moved.backupPhone, null);
  assert.deepEqual(await startTransfer(buyer, phone.imei), { error: "ALREADY_YOURS" });
});

test("a code asked for one buyer does not work for another; unknown and reported phones are refused", async () => {
  const seller = await account("Sotuvchi");
  const buyer = await account("Xaridor");
  const other = await account("Boshqa odam");
  const phone = await ownedBy(seller);

  const code = await codeFor(buyer, phone.imei);
  assert.deepEqual(await confirmTransfer({ userId: other, role: "USER" }, phone.imei, code), { error: "INVALID_CODE" });

  assert.deepEqual(await startTransfer(buyer, randomImei()), { error: "NOT_OWNED" });

  const stolen = await ownedBy(seller);
  await reportOwnedPhone({ phone: stolen, ownerPhone: "+998901234567", userId: seller, status: "STOLEN", description: "Avtobusda o'g'irlandi, Chorsu bekatida.", caseNumber: null });
  assert.deepEqual(await startTransfer(buyer, stolen.imei), { error: "REPORT_OPEN" });
});

test("with charging on, the buyer pays the role price; without funds the code is not spent", async (t) => {
  const prev = process.env.WALLET_CHARGING;
  t.after(() => {
    process.env.WALLET_CHARGING = prev;
  });
  process.env.WALLET_CHARGING = "on";
  const seller = await account("Do'kon emas");
  const store = await account("Do'kon xaridor");
  const phone = await ownedBy(seller);

  const code = await codeFor(store, phone.imei);
  const broke = await confirmTransfer({ userId: store, role: "PARTNER" }, phone.imei, code);
  assert.deepEqual(broke, { error: "INSUFFICIENT_FUNDS", price: 2000, balance: 0 });

  await applyWalletChange({ userId: store, amount: 3000, kind: "TOPUP", note: "test", createdBy: null });
  const done = await confirmTransfer({ userId: store, role: "PARTNER" }, phone.imei, code);
  assert.ok("phoneId" in done && done.price === 2000, JSON.stringify(done));
  assert.equal((await walletOwner(store))?.balance, 1000);
});
