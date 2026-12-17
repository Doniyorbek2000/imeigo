import test from "node:test";
import assert from "node:assert/strict";
import { buildValidImei } from "../src/lib/luhn";
import { addOwnedPhone, listOwnedPhones, registerOwnerAccount, reportOwnedPhone, resetOwnerPassword } from "../src/lib/owner";
import { confirmHandover, confirmTransfer, listHandovers, startHandover, startTransfer } from "../src/lib/transfer";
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

test("a store registers a phone to a new customer: the customer gets an account, the store keeps only masked data", async (t) => {
  const prev = process.env.WALLET_CHARGING;
  t.after(() => {
    process.env.WALLET_CHARGING = prev;
  });
  process.env.WALLET_CHARGING = "on";
  const store = await account("Malika Nasiya");
  await applyWalletChange({ userId: store, amount: 2000, kind: "TOPUP", note: "test", createdBy: null });
  const imei = randomImei();
  const customer = randomPhone12();
  const buyer = { imei, phone12: customer, name: "Alisher Valiyev" };

  const started = await startHandover(store, imei, customer);
  assert.ok("code" in started, JSON.stringify(started));
  const sender = { userId: store, role: "PARTNER" as const, name: "Malika Nasiya" };
  assert.deepEqual(await confirmHandover(sender, buyer, started.code === "0000" ? "1111" : "0000"), { error: "INVALID_CODE" });
  const done = await confirmHandover(sender, buyer, started.code);
  assert.ok("phoneId" in done && done.isNewAccount && done.price === 2000, JSON.stringify(done));
  assert.equal((await walletOwner(store))?.balance, 0);

  // The customer signs in on that number with the SMS "forgot password" step and sees the phone.
  const signedIn = await resetOwnerPassword(customer, "newpass123");
  assert.equal(signedIn?.id, done.recipientId);
  const [phone] = (await listOwnedPhones(done.recipientId)).data;
  assert.equal(phone.imei, imei);
  assert.deepEqual(phone.previousOwners, ["Malika Nasiya"]);

  const [seen] = await listHandovers(store);
  assert.deepEqual(Object.keys(seen).sort(), ["createdAt", "id", "price", "toName", "toPhone"], "no IMEI in the store's view");
  assert.equal(seen.toName, "Al***** Va*****");
  assert.equal(seen.toPhone, `+${customer.slice(0, 5)} *** ** ${customer.slice(10)}`);
});

test("an owner hands their own phone to an existing account; foreign, repeated and self handovers are refused", async () => {
  const seller = await account("Sotuvchi Ega");
  const buyerPhone = randomPhone12();
  const { data: reg } = await registerOwnerAccount({ phone12: buyerPhone, name: "Xaridor Bor", password: "secret123" });
  assert.ok(reg.user);
  const phone = await ownedBy(seller);
  const sender = { userId: seller, role: "USER" as const, name: "Sotuvchi Ega" };
  const input = { imei: phone.imei, phone12: buyerPhone, name: "Boshqa ism yozildi" };

  const started = await startHandover(seller, phone.imei, buyerPhone);
  assert.ok("code" in started);
  const done = await confirmHandover(sender, input, started.code);
  assert.ok("phoneId" in done && !done.isNewAccount && done.phoneId === phone.id, JSON.stringify(done));
  const [moved] = (await listOwnedPhones(reg.user.id)).data;
  assert.equal(moved.label, null, "the seller's label stays behind");
  assert.equal((await listOwnedPhones(seller)).data.length, 0);

  assert.deepEqual(await startHandover(seller, phone.imei, buyerPhone), { error: "ALREADY_THEIRS" });
  const other = await account("Uchinchi");
  assert.deepEqual(await startHandover(other, phone.imei, randomPhone12()), { error: "OWNED_BY_OTHER" });
  assert.deepEqual(await startHandover(reg.user.id, randomImei(), buyerPhone), { error: "SELF" });
});
