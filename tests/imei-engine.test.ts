import test from "node:test";
import assert from "node:assert/strict";
import {
  buildValidImei,
  computeImeiCheckDigit,
  validateImeiLuhn,
} from "../src/lib/luhn";
import { deviceName } from "../src/lib/device-name";
import { decodeTac } from "../src/lib/tac-db";
import { tidyDevice } from "../src/lib/tac-names";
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

test("TAC decoder names real phones from the model database", () => {
  const names = (tac: string) => deviceName(decodeTac(tac));
  assert.equal(names("862244065102759"), "Xiaomi Note 12 Pro 4G");
  assert.equal(names("35463810"), "Samsung Galaxy A30");
  assert.equal(names("35891244"), "Tecno Spark 10 Pro");
  assert.equal(names("86782908"), "OnePlus 15");
  // First and last lines of the file, and a TAC with leading zeros.
  assert.equal(decodeTac("99002176").recognized, true);
  assert.equal(names("01174300"), "Apple iPhone 3G");
});

test("Unknown or broken TAC gives no name instead of a guess", () => {
  for (const raw of ["35614582998877", "3546", "", "abc"]) {
    const device = decodeTac(raw);
    assert.deepEqual([device.brand, device.model, device.recognized], ["", "", false], raw);
  }
});

test("TAC source names are tidied, and rows that name no device are dropped", () => {
  assert.deepEqual(tidyDevice("SAMSUNG", "SAMSUNG GALAXY A30S, Samsung SM-A307FN/DS2019"), { brand: "Samsung", model: "Galaxy A30S" });
  assert.deepEqual(tidyDevice("ZTE", "ZTE, ZTE BLADE X10 II"), { brand: "ZTE", model: "Blade X10 II" });
  assert.deepEqual(tidyDevice("OPPO", "OPPO CPH2737, Oppo CPH2737, Oppo Reno 14 5G, 2025"), { brand: "OPPO", model: "Reno 14 5G" });
  assert.deepEqual(tidyDevice("OPPO", "OPPO CPH3037"), { brand: "OPPO", model: "CPH3037" });
  assert.deepEqual(tidyDevice("ZTE", "ZTE"), { brand: "ZTE", model: "" });
  assert.equal(tidyDevice("GOOGLE", "GOOGLE, N/A, GOOGLE THIS IS A TEST IMEI TO BE USED"), null);
  assert.equal(tidyDevice("X", "X <a href=x>"), null);
});

test("Demo records carry the same names as the model database", () => {
  for (const r of SEED_IMEI_RECORDS) {
    assert.deepEqual([r.brand, r.model], [decodeTac(r.imei).brand, decodeTac(r.imei).model], r.id);
  }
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
