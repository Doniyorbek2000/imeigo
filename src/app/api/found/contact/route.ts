import { NextRequest, NextResponse } from "next/server";
import { findLostPhoneContact } from "@/lib/found";
import { validateImeiLuhn } from "@/lib/luhn";
import { rateLimit } from "@/lib/rate-limit";

// Tight: this returns personal numbers, so IMEI guessing must stay slow.
const LOOKUP_LIMIT = 20;
const LOOKUP_WINDOW_MS = 60 * 60 * 1000;

/** GET /api/found/contact?imei= — the owner's name and numbers, only for a phone published as LOST or STOLEN. */
export async function GET(request: NextRequest) {
  const limited = rateLimit(request, "found-contact", LOOKUP_LIMIT, LOOKUP_WINDOW_MS);
  if (limited) return limited;
  const luhn = validateImeiLuhn(request.nextUrl.searchParams.get("imei") ?? "");
  if (!luhn.isValid) return NextResponse.json({ error: "INVALID_IMEI" }, { status: 400 });
  const contact = await findLostPhoneContact(luhn.normalized);
  return NextResponse.json({ contact }, { headers: { "Cache-Control": "no-store" } });
}
