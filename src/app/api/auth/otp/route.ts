import { NextRequest, NextResponse } from "next/server";
import { isEmailTaken, normalizeEmail, normalizeUzPhone, ownerExists, storeLoginKey } from "@/lib/owner";
import { issueOtp, type OtpPurpose } from "@/lib/otp";
import { rateLimit } from "@/lib/rate-limit";
import { otpMessage, sendSms } from "@/lib/sms";

const PURPOSES: OtpPurpose[] = ["REGISTER", "RESET", "STORE_REGISTER"];

/** Public: texts a 4-digit code to an Uzbek mobile number, for owner or store sign-up, or password reset. */
export async function POST(request: NextRequest) {
  // Each call can cost a paid SMS: per-IP cap here, per-number cap and 60 s cooldown in issueOtp.
  const limited = rateLimit(request, "otp-send", 5, 60 * 60 * 1000);
  if (limited) return limited;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const phone12 = normalizeUzPhone(typeof body?.phone === "string" ? body.phone : "");
  const purpose = PURPOSES.find((p) => p === body?.purpose);
  if (!phone12) return NextResponse.json({ error: "INVALID_PHONE" }, { status: 400 });
  if (!purpose) return NextResponse.json({ error: "GENERIC" }, { status: 400 });

  if (purpose === "STORE_REGISTER" && (await isEmailTaken(storeLoginKey(phone12)))) {
    return NextResponse.json({ error: "PHONE_EXISTS" }, { status: 409 });
  }
  const exists = await ownerExists(phone12);
  if (purpose === "REGISTER" && exists) return NextResponse.json({ error: "PHONE_EXISTS" }, { status: 409 });
  // Sign-up form may carry the optional email: reject a bad or taken one before paying for an SMS.
  const rawEmail = purpose === "REGISTER" && typeof body?.email === "string" ? body.email.trim() : "";
  if (rawEmail) {
    const email = normalizeEmail(rawEmail);
    if (!email) return NextResponse.json({ error: "INVALID_EMAIL" }, { status: 400 });
    if (await isEmailTaken(email)) return NextResponse.json({ error: "EMAIL_EXISTS" }, { status: 409 });
  }
  // Unknown number on reset: answer the same as a real send, so this cannot be used to probe for accounts.
  if (purpose === "RESET" && !exists) return NextResponse.json({ sent: true });

  const issued = await issueOtp(phone12, purpose);
  if ("error" in issued) return NextResponse.json({ error: issued.error }, { status: 429 });

  try {
    await sendSms(phone12, otpMessage(issued.code));
  } catch (error) {
    console.error("[otp] SMS send failed:", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "SMS_FAILED" }, { status: 503 });
  }
  return NextResponse.json({ sent: true });
}
