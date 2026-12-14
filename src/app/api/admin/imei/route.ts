import { NextResponse } from "next/server";
import { lookupImeiForAdmin } from "@/lib/admin-users";
import { validateImeiLuhn } from "@/lib/luhn";
import { ADMIN_STATUSES, adminSetImeiStatus, type AdminStatus } from "@/lib/phone-status";
import { announceAdminStatus } from "@/lib/telegram/events";
import { requireAdmin } from "../require-admin";

/** One IMEI's full picture: records, accounts that saved it, finder messages, check count. */
export async function GET(request: Request) {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;
  const luhn = validateImeiLuhn(new URL(request.url).searchParams.get("imei") ?? "");
  if (!luhn.isValid) return NextResponse.json({ error: "INVALID_IMEI" }, { status: 400 });
  return NextResponse.json({ imei: luhn.normalized, ...(await lookupImeiForAdmin(luhn.normalized)) });
}

/** Sets the IMEI's status (replacing open records) or, with CLEAN, closes them all. Body: { imei, status } */
export async function POST(request: Request) {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;
  const body = (await request.json().catch(() => null)) as { imei?: unknown; status?: unknown } | null;
  const luhn = validateImeiLuhn(typeof body?.imei === "string" ? body.imei : "");
  if (!luhn.isValid) return NextResponse.json({ error: "INVALID_IMEI" }, { status: 400 });
  const status = body?.status;
  if (typeof status !== "string" || !ADMIN_STATUSES.includes(status as AdminStatus)) {
    return NextResponse.json({ error: "INVALID_STATUS" }, { status: 400 });
  }
  const result = await adminSetImeiStatus(luhn.normalized, status as AdminStatus, session.name);
  await announceAdminStatus(result.ownerIds, luhn.normalized, status);
  return NextResponse.json({ ok: true, closed: result.closed });
}
