import { NextRequest, NextResponse } from "next/server";
import { announceNewUser } from "@/lib/telegram/events";
import { isEmailTaken, normalizeEmail, normalizeUzPhone, registerOwnerAccount } from "@/lib/owner";
import { verifyOtp } from "@/lib/otp";
import { rateLimit } from "@/lib/rate-limit";
import { OWNER_PASSWORD_MIN, ownerSessionResponse } from "../owner-session";

const NAME_MAX = 80;

/** Public: a phone owner signs up with name + Uzbek mobile number + password, proving the number with an SMS code. */
export async function POST(request: NextRequest) {
  const limited = rateLimit(request, "owner-register", 5, 60 * 60 * 1000);
  if (limited) return limited;

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const name = typeof body?.name === "string" ? body.name.trim().slice(0, NAME_MAX) : "";
  const phone12 = normalizeUzPhone(typeof body?.phone === "string" ? body.phone : "");
  const password = typeof body?.password === "string" ? body.password : "";
  const code = typeof body?.code === "string" ? body.code.trim() : "";
  const rawEmail = typeof body?.email === "string" ? body.email.trim() : "";
  const email = rawEmail ? normalizeEmail(rawEmail) : null;

  if (!phone12) return NextResponse.json({ error: "INVALID_PHONE" }, { status: 400 });
  if (name.length < 2) return NextResponse.json({ error: "INVALID_NAME" }, { status: 400 });
  if (password.length < OWNER_PASSWORD_MIN) return NextResponse.json({ error: "INVALID_PASSWORD" }, { status: 400 });
  if (rawEmail && !email) return NextResponse.json({ error: "INVALID_EMAIL" }, { status: 400 });
  // Checked before the code, so a taken email does not burn the SMS code.
  if (email && (await isEmailTaken(email))) return NextResponse.json({ error: "EMAIL_EXISTS" }, { status: 409 });
  if (!(await verifyOtp(phone12, "REGISTER", code))) return NextResponse.json({ error: "INVALID_CODE" }, { status: 400 });

  const { data } = await registerOwnerAccount({ phone12, name, password, email });
  if (data.error) return NextResponse.json({ error: data.error }, { status: 409 });
  await announceNewUser({ name: data.user.name, phone: data.user.phone });
  return ownerSessionResponse(data.user, 201);
}
