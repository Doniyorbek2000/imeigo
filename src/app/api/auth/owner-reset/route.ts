import { NextRequest, NextResponse } from "next/server";
import { normalizeUzPhone, resetOwnerPassword } from "@/lib/owner";
import { verifyOtp } from "@/lib/otp";
import { rateLimit } from "@/lib/rate-limit";
import { OWNER_PASSWORD_MIN, ownerSessionResponse } from "../owner-session";

/** Public: a phone owner sets a new password with an SMS code sent to the account's number, and is signed in. */
export async function POST(request: NextRequest) {
  const limited = rateLimit(request, "owner-reset", 10, 60 * 60 * 1000);
  if (limited) return limited;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const phone12 = normalizeUzPhone(typeof body?.phone === "string" ? body.phone : "");
  const password = typeof body?.password === "string" ? body.password : "";
  const code = typeof body?.code === "string" ? body.code.trim() : "";

  if (!phone12) return NextResponse.json({ error: "INVALID_PHONE" }, { status: 400 });
  if (password.length < OWNER_PASSWORD_MIN) return NextResponse.json({ error: "INVALID_PASSWORD" }, { status: 400 });
  if (!(await verifyOtp(phone12, "RESET", code))) return NextResponse.json({ error: "INVALID_CODE" }, { status: 400 });

  const user = await resetOwnerPassword(phone12, password);
  // A RESET code is only ever sent to a number with an account, so this is a deleted-meanwhile edge case.
  if (!user) return NextResponse.json({ error: "INVALID_CODE" }, { status: 400 });
  return ownerSessionResponse(user, 200);
}
