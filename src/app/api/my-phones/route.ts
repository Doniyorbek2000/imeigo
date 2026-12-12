import { NextRequest, NextResponse } from "next/server";
import { parseOptionalImei2, parseOptionalSerial, validateImeiLuhn } from "@/lib/luhn";
import { addOwnedPhone, listOwnedPhones, OWNER_LABEL_MAX } from "@/lib/owner";
import { rateLimit } from "@/lib/rate-limit";
import { requireSession } from "./session";

export async function GET() {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const { data } = await listOwnedPhones(session.userId);
  return NextResponse.json({ phones: data });
}

/** Saves one of the owner's phones. Body: { imei, imei2?, serialNumber?, label? } */
export async function POST(request: NextRequest) {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const limited = rateLimit(request, "owned-phone-add", 30, 60 * 60 * 1000);
  if (limited) return limited;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const luhn = validateImeiLuhn(typeof body?.imei === "string" ? body.imei : "");
  if (!luhn.isValid) return NextResponse.json({ error: "INVALID_IMEI" }, { status: 400 });
  const imei2 = parseOptionalImei2(body?.imei2, luhn.normalized);
  if (imei2 === "invalid") return NextResponse.json({ error: "INVALID_IMEI2" }, { status: 400 });
  const serial = parseOptionalSerial(body?.serialNumber);
  if (serial === "invalid") return NextResponse.json({ error: "INVALID_SERIAL" }, { status: 400 });
  const label = typeof body?.label === "string" ? body.label.trim().slice(0, OWNER_LABEL_MAX) || null : null;

  const { data } = await addOwnedPhone({
    userId: session.userId,
    imei: luhn.normalized,
    imei2,
    serialNumber: serial,
    label,
  });
  if ("error" in data) {
    return NextResponse.json({ error: data.error }, { status: data.error === "DUPLICATE" ? 409 : 400 });
  }
  return NextResponse.json({ phone: data.phone }, { status: 201 });
}
