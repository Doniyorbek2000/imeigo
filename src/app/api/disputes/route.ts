import { NextRequest, NextResponse } from "next/server";
import { validateImeiLuhn } from "@/lib/luhn";
import { createDispute } from "@/lib/disputes";
import { announceNewDispute } from "@/lib/telegram/events";
import { rateLimit } from "@/lib/rate-limit";

const MAX_MESSAGE = 1000;

/** Public: the phone owner disputes a record. Admin reviews it; nothing changes automatically. */
export async function POST(request: NextRequest) {
  const limited = rateLimit(request, "dispute", 5, 60 * 60 * 1000);
  if (limited) return limited;

  const body = await request.json().catch(() => null);
  const luhn = validateImeiLuhn(typeof body?.imei === "string" ? body.imei : "");
  const phone = typeof body?.phone === "string" ? body.phone.trim().slice(0, 40) : "";
  const message = typeof body?.message === "string" ? body.message.trim().slice(0, MAX_MESSAGE) : "";

  if (!luhn.isValid) {
    return NextResponse.json({ error: "INVALID_IMEI" }, { status: 400 });
  }
  if (phone.replace(/\D/g, "").length < 9 || message.length < 10) {
    return NextResponse.json({ error: "MISSING_FIELDS" }, { status: 400 });
  }

  const { data } = await createDispute({ imei: luhn.normalized, phone, message });
  await announceNewDispute(data);
  return NextResponse.json({ ok: true, id: data.id }, { status: 201 });
}
