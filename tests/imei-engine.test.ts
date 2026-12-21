import test from "node:test";
import assert from "node:assert/strict";
import {
  buildValidImei,
  computeImeiCheckDigit,
  validateImeiLuhn,
} from "../src/lib/luhn";
import { decodeTac } from "../src/lib/tac-db";
import {
  SAMPLE_CLEAN_TEST_IMEIS,
  SEED_IMEI_RECORDS,
} from "../src/lib/seed-data";
import { lookupImei } from "../src/lib/imei-service";
import { formatStatusCard } from "../src/lib/telegram/bot-check";

test("Luhn algorithm validates and detects corrupted check digits", () => {
  const valid = buildValidImei("35891244019283");
  assert.equal(valid.length, 15);
  assert.equal(validateImeiLuhn(valid).isValid, true);

  // Corrupt the last digit
  const lastDigit = Number(valid[14]);
  const badDigit = (lastDigit + 1) % 10;
  const corrupted = `${valid.slice(0, 14)}${badDigit}`;
  const res = validateImeiLuhn(corrupted);
  assert.equal(res.isLengthValid, true);
  assert.equal(res.isLuhnValid, false);
  assert.equal(res.isValid, false);
  assert.equal(res.expectedCheckDigit, computeImeiCheckDigit(valid.slice(0, 14)));
});

test("Luhn validator strips spaces and dashes and rejects wrong lengths", () => {
  const valid = buildValidImei("35267890112233");
  const formatted = `${valid.slice(0, 2)} ${valid.slice(2, 8)}-${valid.slice(8, 14)}-${valid.slice(14)}`;
  assert.equal(validateImeiLuhn(formatted).isValid, true);
  assert.equal(validateImeiLuhn("12345").isValid, false);
  assert.equal(validateImeiLuhn("35891244019283A").isValid, false);
});

test("TAC decoder identifies Uzbekistan popular phone models", () => {
  const iphone = decodeTac("358912440192830");
  assert.equal(iphone.brand, "Apple");
  assert.equal(iphone.model, "iPhone 15 Pro Max");
  assert.equal(iphone.recognized, true);

  const samsung = decodeTac("352678901122330");
  assert.equal(samsung.brand, "Samsung");
  assert.equal(samsung.model, "Galaxy S24 Ultra");

  const xiaomi = decodeTac("864201065544330");
  assert.equal(xiaomi.brand, "Xiaomi");
  assert.equal(xiaomi.model, "Redmi Note 13 Pro 5G");
});

test("All seeded IMEIs have valid Luhn checksums and cover all statuses", () => {
  assert.ok(SEED_IMEI_RECORDS.length >= 12);
  for (const rec of SEED_IMEI_RECORDS) {
    assert.equal(
      validateImeiLuhn(rec.imei).isValid,
      true,
      `Seeded IMEI ${rec.imei} (${rec.id}) must be Luhn-valid`
    );
  }
  for (const imei of SAMPLE_CLEAN_TEST_IMEIS) {
    assert.equal(validateImeiLuhn(imei).isValid, true);
  }
});

test("lookupImei returns accurate verdicts across Not-found, Installment, Danger, Paid-Off, and Pending", async () => {
  // 1. Clean test IMEI
  const cleanRes = await lookupImei(SAMPLE_CLEAN_TEST_IMEIS[0], {
    channel: "WEB",
  });
  assert.equal(cleanRes.valid, true);
  assert.equal(cleanRes.verdict, "NOT_FOUND");
  assert.equal(cleanRes.activeRecord, null);

  // 2. Active Installment (rec_1)
  const instRes = await lookupImei(SEED_IMEI_RECORDS[0].imei, {
    channel: "WEB",
  });
  assert.equal(instRes.valid, true);
  assert.equal(instRes.verdict, "INSTALLMENT");
  assert.equal(instRes.activeRecord?.status, "INSTALLMENT");

  // 3. Stolen (rec_5) -> DANGER
  const stolenRes = await lookupImei(SEED_IMEI_RECORDS[4].imei, {
    channel: "TELEGRAM",
    telegramUser: "@test_user",
  });
  assert.equal(stolenRes.valid, true);
  assert.equal(stolenRes.verdict, "DANGER");
  assert.equal(stolenRes.activeRecord?.status, "STOLEN");

  const tgCard = formatStatusCard(stolenRes);
  assert.match(tgCard, /O'g'irlangan yoki yo'qolgan/);
  assert.doesNotMatch(tgCard, /STOLEN/, "no raw status codes for people");

  // 4. Paid-Off (rec_9) -> PAID_OFF (credit closed, not "clean") with paidOffHistoryCount >= 1
  const paidRes = await lookupImei(SEED_IMEI_RECORDS[8].imei);
  assert.equal(paidRes.verdict, "PAID_OFF");
  assert.equal(paidRes.activeRecord, null);
  assert.ok(paidRes.paidOffHistoryCount >= 1);

  // 5. Pending moderation record (rec_11) -> not exposed until Admin approves
  const pendingRes = await lookupImei(SEED_IMEI_RECORDS[10].imei);
  assert.equal(pendingRes.verdict, "NOT_FOUND");
  assert.equal(pendingRes.activeRecord, null);
});
