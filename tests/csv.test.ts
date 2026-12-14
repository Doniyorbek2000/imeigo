import { test } from "node:test";
import assert from "node:assert/strict";
import { csvCell, toCsv } from "../src/lib/csv";

test("csvCell quotes text, doubles quotes and keeps phone numbers as they are", () => {
  assert.equal(csvCell('Ali "Do\'kon"'), '"Ali ""Do\'kon"""');
  assert.equal(csvCell("+998901234567"), '"+998901234567"');
  assert.equal(csvCell(-5000), '"-5000"');
  assert.equal(csvCell(null), '""');
});

test("csvCell neutralises cells Excel would run as a formula", () => {
  assert.equal(csvCell("=HYPERLINK(\"http://x\")"), '"\'=HYPERLINK(""http://x"")"');
  assert.equal(csvCell("@SUM(A1)"), '"\'@SUM(A1)"');
  assert.equal(csvCell("+1+cmd"), '"\'+1+cmd"');
});

test("toCsv starts with a BOM and uses CRLF rows", () => {
  const out = toCsv(["Ism", "Summa"], [["Vali", 5000]]);
  assert.ok(out.startsWith("﻿\"Ism\""));
  assert.equal(out.split("\r\n").length, 2);
});
