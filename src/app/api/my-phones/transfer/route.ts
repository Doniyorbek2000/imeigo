import { NextRequest, NextResponse } from "next/server";
import { validateImeiLuhn } from "@/lib/luhn";
import { heldPhoneName } from "@/lib/holder-privacy";
import { maskPhone } from "@/lib/mask";
import { rateLimit } from "@/lib/rate-limit";
import { otpMessage, sendSms } from "@/lib/sms";
import { notifyUser } from "@/lib/telegram/notify";
import { confirmTransfer, startTransfer } from "@/lib/transfer";
import { requireSession } from "../session";

const STATUS: Record<string, number> = {
  NOT_OWNED: 404,
  ALREADY_YOURS: 409,
  REPORT_OPEN: 409,
  LIMIT: 400,
  OWNER_UNREACHABLE: 409,
  CODE_COOLDOWN: 429,
  CODE_LIMIT: 429,
  INVALID_CODE: 400,
  INSUFFICIENT_FUNDS: 402,
};

/**
 * A buyer takes over a phone another IMEGO account saved.
 * { action: "send", imei }: SMS code to the current owner. { action: "confirm", imei, code }: moves the phone.
 */
export async function POST(request: NextRequest) {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const body = (await request.json().catch(() => null)) as { action?: unknown; imei?: unknown; code?: unknown } | null;
  const luhn = validateImeiLuhn(typeof body?.imei === "string" ? body.imei : "");
  if (!luhn.isValid) return NextResponse.json({ error: "INVALID_IMEI" }, { status: 400 });
  const imei = luhn.normalized;

  if (body?.action === "send") {
    // Each send is a paid SMS to someone else's number.
    const limited = rateLimit(request, "transfer-send", 5, 60 * 60 * 1000);
    if (limited) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });
    const started = await startTransfer(session.userId, imei);
    if ("error" in started) return NextResponse.json({ error: started.error }, { status: STATUS[started.error] ?? 400 });
    try {
      await sendSms(started.ownerPhone12, otpMessage(started.code, "TRANSFER"));
    } catch (err) {
      console.error("[transfer/send] sms failed", err instanceof Error ? err.message : err);
      return NextResponse.json({ error: "SMS_FAILED" }, { status: 502 });
    }
    const held = await heldPhoneName(started.ownerId, started.imei);
    // The bot message says what the code is for, which the fixed SMS template cannot.
    void notifyUser(
      started.ownerId,
      `📱 ${session.name} ${held ?? `IMEI ${started.imei}`} telefoningizni o'z nomiga o'tkazmoqchi.\n` +
        `Telefonni unga sotgan bo'lsangiz, SMS'dagi kodni ayting: ${started.code}\n` +
        `Sotmagan bo'lsangiz, kodni hech kimga bermang.`
    );
    return NextResponse.json({ ok: true, masked: maskPhone(started.ownerPhone12) });
  }

  if (body?.action === "confirm") {
    const limited = rateLimit(request, "transfer-confirm", 20, 60 * 60 * 1000);
    if (limited) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });
    const code = typeof body.code === "string" ? body.code.trim() : "";
    const done = await confirmTransfer({ userId: session.userId, role: session.role }, imei, code);
    if ("error" in done) return NextResponse.json(done, { status: STATUS[done.error] ?? 400 });
    void notifyUser(done.fromUserId, `✅ ${done.heldName ?? `IMEI ${imei}`} telefoningiz ${session.name} nomiga o'tkazildi. U endi ro'yxatingizda yo'q.`);
    return NextResponse.json({ ok: true, price: done.price });
  }

  return NextResponse.json({ error: "BAD_REQUEST" }, { status: 400 });
}
