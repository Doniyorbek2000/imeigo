import test from "node:test";
import assert from "node:assert/strict";
import { registerOwnerAccount } from "../src/lib/owner";
import { getWallet } from "../src/lib/wallet";
import { handlePaymeWallet } from "../src/lib/wallet-payme";
import { clickSign, handleClickWallet, type ClickFields } from "../src/lib/wallet-click";
import { bonusFor, getPromos, promoForAccount, setPromo } from "../src/lib/promo";
import { createPromoCode, parsePromoCodeInput, redeemPromoCode, setPromoCodeActive, type PromoCodeInput } from "../src/lib/promo-code";

process.env.CLICK_WALLET_SERVICE_ID = "1234";
process.env.CLICK_WALLET_MERCHANT_ID = "5678";
process.env.CLICK_WALLET_SECRET_KEY = "click-test-secret";

async function newUser(): Promise<string> {
  const phone12 = `99894${String(Math.floor(Math.random() * 10_000_000)).padStart(7, "0")}`;
  const { data } = await registerOwnerAccount({ phone12, name: "Aksiya Test", password: "secret123" });
  assert.ok(data.user);
  return data.user.id;
}

async function paymeTopUp(userId: string, som: number): Promise<string> {
  const id = `promo_${Date.now()}_${Math.random()}`;
  await handlePaymeWallet("CreateTransaction", { id, time: Date.now(), amount: som * 100, account: { order_id: `imego-${userId}` } });
  await handlePaymeWallet("PerformTransaction", { id });
  return id;
}

const balance = async (userId: string) => (await getWallet(userId, "USER")).balance;
const uniqueCode = (prefix: string) => `${prefix}${Math.floor(Math.random() * 1e9)}`;

test("bonus share rounds down and the admin percent is checked", async () => {
  assert.equal(bonusFor(10_000, 50), 5_000);
  assert.equal(bonusFor(3_333, 50), 1_666);
  assert.equal(await setPromo("USER", 101, "Admin"), false);
  assert.equal(await setPromo("USER", 12.5, "Admin"), false);
  assert.equal(await setPromo("ADMIN" as "USER", 10, "Admin"), false);
});

test("a running promotion adds its share to Payme and Click top-ups, and a Payme cancel takes it back", async () => {
  const userId = await newUser();
  assert.equal(await setPromo("USER", 50, "Admin"), true);
  assert.equal((await getPromos()).USER, 50);
  assert.equal((await promoForAccount(userId, "USER")).percent, 50);

  const id = await paymeTopUp(userId, 10_000);
  await handlePaymeWallet("PerformTransaction", { id });
  assert.equal(await balance(userId), 15_000, "10 000 + 50% bonus, once");

  const cancelled = await handlePaymeWallet("CancelTransaction", { id, reason: 5 });
  assert.ok("result" in cancelled);
  assert.equal(await balance(userId), 0, "the payment and its bonus both go back");

  const clickId = String(Math.floor(Math.random() * 1e9));
  const call = (f: Partial<ClickFields> & { action: string }) => {
    const all = { service_id: "1234", click_paydoc_id: "1", sign_time: "2026-12-18 10:00:00", error: "0", error_note: "Success", click_trans_id: clickId, merchant_trans_id: userId, amount: "20000", ...f } as ClickFields;
    return { ...all, sign_string: clickSign(all, "click-test-secret") };
  };
  await handleClickWallet(call({ action: "0" }));
  assert.equal((await handleClickWallet(call({ action: "1", merchant_prepare_id: clickId }))).error, 0);
  assert.equal(await balance(userId), 30_000);

  await setPromo("USER", 0, "Admin");
  await paymeTopUp(userId, 1_000);
  assert.equal(await balance(userId), 31_000, "no bonus once the promotion is off");
});

test("promo codes: so'm at once, percent on the next top-up, each account once", async () => {
  await setPromo("USER", 0, "Admin");
  const userId = await newUser();

  const gift = parsePromoCodeInput({ code: uniqueCode("gift"), kind: "AMOUNT", value: 7000, audience: "USER", maxUses: 1 }) as PromoCodeInput;
  assert.ok(!("error" in gift));
  assert.equal(await createPromoCode(gift, "Admin"), true);
  assert.equal(await createPromoCode(gift, "Admin"), false, "the same code twice");

  assert.deepEqual(await redeemPromoCode(userId, "USER", gift.code.toLowerCase()), { ok: true, kind: "AMOUNT", value: 7000 });
  assert.equal(await balance(userId), 7_000);
  assert.deepEqual(await redeemPromoCode(userId, "USER", gift.code), { error: "ALREADY_USED" });
  assert.deepEqual(await redeemPromoCode(await newUser(), "USER", gift.code), { error: "USED_UP" }, "maxUses 1");

  const pct = parsePromoCodeInput({ code: uniqueCode("pct"), kind: "PERCENT", value: 100 }) as PromoCodeInput;
  await createPromoCode(pct, "Admin");
  assert.deepEqual(await redeemPromoCode(userId, "PARTNER", pct.code), { ok: true, kind: "PERCENT", value: 100 }, "ALL fits any role");
  assert.equal((await promoForAccount(userId, "USER")).codePercent, 100);
  await paymeTopUp(userId, 5_000);
  assert.equal(await balance(userId), 17_000, "7 000 + 5 000 + 100% of 5 000");
  await paymeTopUp(userId, 5_000);
  assert.equal(await balance(userId), 22_000, "the percent code is used up by one top-up");

  const stores = parsePromoCodeInput({ code: uniqueCode("shop"), kind: "AMOUNT", value: 1000, audience: "PARTNER" }) as PromoCodeInput;
  await createPromoCode(stores, "Admin");
  assert.deepEqual(await redeemPromoCode(userId, "USER", stores.code), { error: "NOT_FOR_YOU" });
  await setPromoCodeActive(stores.code, false);
  assert.deepEqual(await redeemPromoCode(userId, "PARTNER", stores.code), { error: "NOT_FOUND" });

  const old = parsePromoCodeInput({ code: uniqueCode("old"), kind: "AMOUNT", value: 1000, expiresAt: "2020-01-01T00:00:00Z" }) as PromoCodeInput;
  await createPromoCode(old, "Admin");
  assert.deepEqual(await redeemPromoCode(userId, "USER", old.code), { error: "EXPIRED" });
  assert.deepEqual(await redeemPromoCode(userId, "USER", "nope!"), { error: "NOT_FOUND" });

  assert.deepEqual(parsePromoCodeInput({ code: "ab", kind: "AMOUNT", value: 1 }), { error: "BAD_CODE" });
  assert.deepEqual(parsePromoCodeInput({ code: "GOOD1", kind: "PERCENT", value: 150 }), { error: "BAD_VALUE" });
  assert.deepEqual(parsePromoCodeInput({ code: "GOOD1", kind: "AMOUNT", value: 1, maxUses: 0 }), { error: "BAD_MAX_USES" });
});
