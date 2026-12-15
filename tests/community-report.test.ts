import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { buildValidImei } from "../src/lib/luhn";
import { parseCommunityReport } from "../src/lib/community-report";
import { lookupImei } from "../src/lib/imei-service";
import { moderateImeiRecord } from "../src/lib/store";
import { POST as reportPost } from "../src/app/api/reports/route";

function randomImei(): string {
  return buildValidImei(`35891244${String(Math.floor(Math.random() * 1_000_000)).padStart(6, "0")}`);
}

const VALID = {
  status: "STOLEN",
  phone: "+998 90 123 45 67",
  description: "28-noyabr kuni Chorsu bozorida avtobusda o'g'irlandi.",
  caseNumber: "IIB-1234",
  consent: true,
};

test("report validation rejects bad input with a specific code", () => {
  const imei = randomImei();
  assert.deepEqual(parseCommunityReport({ ...VALID, imei: "123" }), { error: "INVALID_IMEI" });
  assert.deepEqual(parseCommunityReport({ ...VALID, imei, status: "INSTALLMENT" }), { error: "INVALID_STATUS" });
  assert.deepEqual(parseCommunityReport({ ...VALID, imei, phone: "12345" }), { error: "INVALID_PHONE" });
  assert.deepEqual(parseCommunityReport({ ...VALID, imei, description: "short" }), { error: "INVALID_DESCRIPTION" });
  assert.deepEqual(parseCommunityReport({ ...VALID, imei, consent: false }), { error: "CONSENT_REQUIRED" });
  assert.deepEqual(parseCommunityReport(null), { error: "INVALID_IMEI" });

  const ok = parseCommunityReport({ ...VALID, imei, caseNumber: "  " });
  assert.ok("data" in ok);
  assert.equal(ok.data.caseNumber, null, "blank case number is stored as null");
});

test("owner report stays hidden until admin approval, and never exposes the reporter's phone", async () => {
  const imei = randomImei();
  const res = await reportPost(
    new NextRequest("http://localhost/api/reports", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": `10.9.${Math.floor(Math.random() * 250)}.1` },
      body: JSON.stringify({ ...VALID, imei }),
    })
  );
  assert.equal(res.status, 201);
  const { id } = (await res.json()) as { id: string };

  assert.equal((await lookupImei(imei)).verdict, "NOT_FOUND", "pending report must not affect buyers");

  await moderateImeiRecord(id, "APPROVE");
  const after = await lookupImei(imei);
  assert.equal(after.verdict, "DANGER");
  assert.equal(after.activeRecord?.sourceType, "COMMUNITY");
  assert.equal(after.activeRecord?.contactInfo, null, "reporter phone is admin-only");
  assert.equal(after.activeRecord?.description, null, "reporter story is admin-only");
  assert.equal(after.activeRecord?.contractNumber, "IIB-1234");
});
