import { NextRequest, NextResponse } from "next/server";
import { normalizeUzPhone } from "@/lib/owner";
import { sendLostCodes } from "@/lib/lost-verified";
import { maskPhone } from "@/lib/mask";
import { rateLimit } from "@/lib/rate-limit";
import { storeForMode } from "../shared";

const ERROR_STATUS = { NO_PHONES: 404, NO_BACKUP_PHONE: 409, CODE_COOLDOWN: 429, CODE_LIMIT: 429, SMS_FAILED: 502 } as const;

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
  const sent = await sendLostCodes(phone12);
  if ("error" in sent) return NextResponse.json({ error: sent.error }, { status: ERROR_STATUS[sent.error] });
  return NextResponse.json({ ok: true, masked: sent.sentTo.map(maskPhone).join(", ") });
}
