import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { issueOtp, verifyOtp } from "@/lib/otp";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { otpMessage, sendSms } from "@/lib/sms";
import { isMdmBridgeConfigured, mdmCall } from "@/lib/telegram/mdm-client";

const HOUR_MS = 60 * 60 * 1000;
const MAX_AGENT = 300;

/** Only phone-owner accounts ("tel:…"): the number was checked by SMS at sign-up. */
async function signerPhone12(): Promise<string | null> {
  return (await getCurrentSession())?.email.match(/^tel:(998\d{9})$/)?.[1] ?? null;
}

/** Installment contracts where the signed-in owner is the buyer or the guarantor. */
export async function GET() {
  const phone12 = await signerPhone12();
  if (!phone12 || !isMdmBridgeConfigured()) return NextResponse.json({ contracts: [] });
  const res = await mdmCall("contracts", { buyerPhone: `+${phone12}` }, {});
  if (!res) return NextResponse.json({ error: "UNAVAILABLE" }, { status: 503 });
  return NextResponse.json(res, { headers: { "Cache-Control": "no-store" } });
}

/** { action: "send", id }: SMS code to the signer. { action: "sign", id, textHash, code }: signs the text they were shown. */
export async function POST(request: NextRequest) {
  const phone12 = await signerPhone12();
  if (!phone12) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const str = (key: string) => (typeof body?.[key] === "string" ? (body[key] as string).trim() : "");
  const id = str("id");
  if (!/^[\w-]{1,64}$/.test(id)) return NextResponse.json({ error: "BAD_REQUEST" }, { status: 400 });

  if (body?.action === "send") {
    if (rateLimit(request, "contract-send", 10, HOUR_MS)) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });
    const res = await mdmCall("contracts", { buyerPhone: `+${phone12}` }, {});
    if (!res) return NextResponse.json({ error: "UNAVAILABLE" }, { status: 503 });
    if (!res.contracts.some((c) => c.id === id && !c.signedAt)) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    const issued = await issueOtp(phone12, "SIGN", Date.now(), id);
    if ("error" in issued) return NextResponse.json({ error: issued.error }, { status: 429 });
    try {
      await sendSms(phone12, otpMessage(issued.code));
    } catch (err) {
      console.error("[my-contracts/send] sms failed", err instanceof Error ? err.message : err);
      return NextResponse.json({ error: "SMS_FAILED" }, { status: 502 });
    }
    return NextResponse.json({ ok: true });
  }

  if (body?.action === "sign") {
    if (rateLimit(request, "contract-sign", 20, HOUR_MS)) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });
    if (!(await verifyOtp(phone12, "SIGN", str("code"), Date.now(), id))) return NextResponse.json({ error: "INVALID_CODE" }, { status: 400 });
    const res = await mdmCall("sign", { buyerPhone: `+${phone12}` }, {
      contractId: id,
      textHash: str("textHash"),
      ip: clientIp(request),
      userAgent: (request.headers.get("user-agent") ?? "").slice(0, MAX_AGENT),
    });
    if (!res) return NextResponse.json({ error: "UNAVAILABLE" }, { status: 503 });
    // The store rewrote the contract after it was shown: the signer must read the new text first.
    if (!res.ok) return NextResponse.json({ error: "CHANGED" }, { status: 409 });
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: "BAD_REQUEST" }, { status: 400 });
}
