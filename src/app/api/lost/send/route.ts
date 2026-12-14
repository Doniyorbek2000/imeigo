import { NextRequest, NextResponse } from "next/server";
import { normalizeUzPhone } from "@/lib/owner";
import { issueOtp } from "@/lib/otp";
import { maskPhone } from "@/lib/lost-verified";
import { listPhonesByNumber } from "@/lib/phone-status";
import { rateLimit } from "@/lib/rate-limit";
import { otpMessage, sendSms } from "@/lib/sms";
import { storeForMode } from "../shared";

/** Sends the SMS code to a number linked to a saved phone. Body: { phone, store? } */
export async function POST(request: NextRequest) {
  const limited = rateLimit(request, "lost-send", 5, 60 * 60 * 1000);
  if (limited) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });
  const body = (await request.json().catch(() => null)) as { phone?: unknown; store?: unknown } | null;
  const by = body?.store === true ? "store" : "self";
  const store = await storeForMode(by);
  if (store instanceof NextResponse) return store;

  const phone12 = normalizeUzPhone(typeof body?.phone === "string" ? body.phone : "");
  if (!phone12) return NextResponse.json({ error: "INVALID_PHONE" }, { status: 400 });
  if ((await listPhonesByNumber(phone12)).length === 0) return NextResponse.json({ error: "NO_PHONES" }, { status: 404 });

  const issued = await issueOtp(phone12, "LOST");
  if ("error" in issued) return NextResponse.json({ error: issued.error }, { status: 429 });
  try {
    await sendSms(phone12, otpMessage(issued.code));
  } catch (err) {
    console.error("[lost/send] sms failed", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "SMS_FAILED" }, { status: 502 });
  }
  return NextResponse.json({ ok: true, masked: maskPhone(phone12) });
}
