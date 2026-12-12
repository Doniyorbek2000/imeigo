import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { parseOptionalImei2, parseOptionalSerial, validateImeiLuhn } from "@/lib/luhn";
import { decodeTac } from "@/lib/tac-db";
import { upsertExternalRecord, withdrawExternalRecord } from "@/lib/store";

/**
 * POST /api/v1/registry/sync — trusted installment systems (NasiyaGuard MDM) push
 * device credit status here, so a public IMEI check shows it immediately.
 * Auth: x-api-key must equal REGISTRY_SYNC_API_KEY.
 * Body: { imei, imei2?, serialNumber?, status: INSTALLMENT|MDM_LOCKED|PAID_OFF, externalRef, storeName, storePhone?, model? }
 *
 * DELETE /api/v1/registry/sync — the store deleted the device: hide its record from buyers.
 * Body: { externalRef }. Idempotent: an unknown externalRef still answers 200 (removed: false).
 */

const STATUSES = new Set(["INSTALLMENT", "MDM_LOCKED", "PAID_OFF"] as const);
type SyncStatus = "INSTALLMENT" | "MDM_LOCKED" | "PAID_OFF";

const DESCRIPTIONS: Record<SyncStatus, string> = {
  INSTALLMENT: "Qurilma nasiyaga sotilgan, to'lov davom etmoqda. To'liq to'lanmaguncha sotib olmang.",
  MDM_LOCKED: "Qurilma to'lov qilinmagani uchun do'kon tomonidan masofadan bloklangan.",
  PAID_OFF: "Nasiya to'liq to'langan.",
};

function authorized(req: NextRequest): boolean {
  const expected = process.env.REGISTRY_SYNC_API_KEY?.trim();
  const given = req.headers.get("x-api-key")?.trim() ?? "";
  if (!expected) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export async function POST(req: NextRequest) {
  if (!authorized(req)) {
    return NextResponse.json({ error: "INVALID_API_KEY" }, { status: 401 });
  }

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "BAD_REQUEST" }, { status: 400 });

  const luhn = validateImeiLuhn(text(body.imei, 32));
  if (!luhn.isValid) {
    return NextResponse.json({ error: "INVALID_IMEI" }, { status: 400 });
  }
  const imei2 = parseOptionalImei2(text(body.imei2, 32), luhn.normalized);
  if (imei2 === "invalid") {
    return NextResponse.json({ error: "INVALID_IMEI2" }, { status: 400 });
  }
  const status = body.status as SyncStatus;
  if (!STATUSES.has(status)) {
    return NextResponse.json({ error: "INVALID_STATUS" }, { status: 400 });
  }
  const externalId = text(body.externalRef, 100);
  const storeName = text(body.storeName, 120);
  if (!externalId || !storeName) {
    return NextResponse.json({ error: "MISSING_FIELDS" }, { status: 400 });
  }

  // A malformed serial must not block a lock/installment status, so it is dropped, not rejected.
  const serial = parseOptionalSerial(text(body.serialNumber, 40));
  const tac = decodeTac(luhn.normalized);
  const { data: record } = await upsertExternalRecord({
    externalRef: `MDM:${externalId}`,
    imei: luhn.normalized,
    imei2,
    serialNumber: serial === "invalid" ? null : serial,
    tac: tac.tac,
    brand: tac.brand,
    model: tac.recognized ? tac.model : text(body.model, 120) || tac.model,
    status,
    storeName,
    contactInfo: text(body.storePhone, 40) || null,
    description: DESCRIPTIONS[status],
  });

  return NextResponse.json({ ok: true, recordId: record.id, status: record.status });
}

export async function DELETE(req: NextRequest) {
  if (!authorized(req)) {
    return NextResponse.json({ error: "INVALID_API_KEY" }, { status: 401 });
  }
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const externalId = text(body?.externalRef, 100);
  if (!externalId) return NextResponse.json({ error: "MISSING_FIELDS" }, { status: 400 });

  const { data: removed } = await withdrawExternalRecord(`MDM:${externalId}`);
  return NextResponse.json({ ok: true, removed });
}
