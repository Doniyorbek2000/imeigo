import { NextRequest, NextResponse } from "next/server";
import { validateImeiLuhn } from "@/lib/luhn";
import { maskPhone } from "@/lib/lost-verified";
import { normalizeUzPhone } from "@/lib/owner";
import { rateLimit } from "@/lib/rate-limit";
import { otpMessage, sendSms } from "@/lib/sms";
import { notifyUser } from "@/lib/telegram/notify";
import { confirmHandover, HANDOVER_NAME_MAX, listHandovers, maskName, startHandover } from "@/lib/transfer";
import { requireSession } from "../session";

const STATUS: Record<string, number> = {
  OWNED_BY_OTHER: 409,
  REPORT_OPEN: 409,
  ALREADY_THEIRS: 409,
  SELF: 400,
  LIMIT: 400,
  CODE_COOLDOWN: 429,
  CODE_LIMIT: 429,
  INVALID_CODE: 400,
  INSUFFICIENT_FUNDS: 402,
};

/** The seller's past handovers, customer masked, no IMEI. */
export async function GET() {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  return NextResponse.json({ handovers: await listHandovers(session.userId) });
}

/**
 * The seller registers a phone to a customer. { action: "send", imei, phone, name }: SMS code to the customer.
 * { action: "confirm", imei, phone, name, code }: the phone goes to the customer's account.
 */
export async function POST(request: NextRequest) {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const luhn = validateImeiLuhn(typeof body?.imei === "string" ? body.imei : "");
  if (!luhn.isValid) return NextResponse.json({ error: "INVALID_IMEI" }, { status: 400 });
  const phone12 = normalizeUzPhone(typeof body?.phone === "string" ? body.phone : "");
  if (!phone12) return NextResponse.json({ error: "INVALID_PHONE" }, { status: 400 });
  const name = typeof body?.name === "string" ? body.name.trim().replace(/\s+/g, " ").slice(0, HANDOVER_NAME_MAX) : "";
  if (name.length < 2) return NextResponse.json({ error: "INVALID_NAME" }, { status: 400 });
  const imei = luhn.normalized;

  if (body?.action === "send") {
    // Each send is a paid SMS to someone else's number.
    const limited = rateLimit(request, "handover-send", 10, 60 * 60 * 1000);
    if (limited) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });
    const started = await startHandover(session.userId, imei, phone12);
    if ("error" in started) return NextResponse.json({ error: started.error }, { status: STATUS[started.error] ?? 400 });
    try {
      // shortcut: the approved Eskiz template says "don't share the code"; swap in a handover template once Eskiz approves one.
      await sendSms(phone12, otpMessage(started.code));
    } catch (err) {
      console.error("[handover/send] sms failed", err instanceof Error ? err.message : err);
      return NextResponse.json({ error: "SMS_FAILED" }, { status: 502 });
    }
    return NextResponse.json({ ok: true, masked: maskPhone(phone12) });
  }

  if (body?.action === "confirm") {
    const limited = rateLimit(request, "handover-confirm", 20, 60 * 60 * 1000);
    if (limited) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });
    const code = typeof body.code === "string" ? body.code.trim() : "";
    const done = await confirmHandover({ userId: session.userId, role: session.role, name: session.name }, { imei, phone12, name }, code);
    if ("error" in done) return NextResponse.json(done, { status: STATUS[done.error] ?? 400 });
    void notifyUser(done.recipientId, `📱 ${session.name} telefonni sizning nomingizga rasmiylashtirdi (IMEI ${imei}). IMEGO'dagi "Mening telefonlarim" bo'limida ko'rinadi.`);
    // Only masked data goes back: the seller's screen keeps nothing it could misuse later.
    return NextResponse.json({ ok: true, price: done.price, isNewAccount: done.isNewAccount, toName: maskName(name), toPhone: maskPhone(phone12) });
  }

  return NextResponse.json({ error: "BAD_REQUEST" }, { status: 400 });
}
