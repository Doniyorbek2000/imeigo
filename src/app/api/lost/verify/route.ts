import { NextRequest, NextResponse } from "next/server";
import { normalizeUzPhone } from "@/lib/owner";
import { verifyOtp } from "@/lib/otp";
import { rateLimit } from "@/lib/rate-limit";
import { phonesView, setLostCookie, signLostProof, storeForMode } from "../shared";

/** Checks the code; on success sets the 15-minute proof cookie and returns the linked phones. Body: { phone, code, store? } */
export async function POST(request: NextRequest) {
  const limited = rateLimit(request, "lost-verify", 20, 60 * 60 * 1000);
  if (limited) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });
  const body = (await request.json().catch(() => null)) as { phone?: unknown; code?: unknown; store?: unknown } | null;
  const by = body?.store === true ? "store" : "self";
  const store = await storeForMode(by);
  if (store instanceof NextResponse) return store;

  const phone12 = normalizeUzPhone(typeof body?.phone === "string" ? body.phone : "");
  const code = typeof body?.code === "string" ? body.code.trim() : "";
  if (!phone12 || !(await verifyOtp(phone12, "LOST", code))) return NextResponse.json({ error: "INVALID_CODE" }, { status: 400 });

  const res = NextResponse.json({ phones: await phonesView(phone12) });
  return setLostCookie(res, await signLostProof(phone12, by, store?.id ?? null));
}
