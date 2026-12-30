import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { validateImeiLuhn } from "@/lib/luhn";
import { maskName, maskPhone } from "@/lib/mask";
import { normalizeUzPhone } from "@/lib/owner";
import { otpMessage, sendSms } from "@/lib/sms";
import { chargeStockFee, refundStockFee } from "@/lib/stock-fee";
import { findActiveApprovedRecordsByImei } from "@/lib/store";
import { decodeTac } from "@/lib/tac-db";
import { notifyUser } from "@/lib/telegram/notify";
import { confirmHandover, HANDOVER_NAME_MAX, releasePhone, startHandover, startRelease } from "@/lib/transfer";
import { recordPrice, walletOwner } from "@/lib/wallet";

const MAX_IMEIS = 10;
/** The first of these on an approved record is what the store should know before it takes the phone in. */
const FLAGS = ["STOLEN", "LOST", "MDM_LOCKED", "INSTALLMENT"] as const;

/** Constant-time check of the shared MDM_BOT_SECRET; off when it is unset. */
function isAuthorized(req: NextRequest): boolean {
  const secret = process.env.MDM_BOT_SECRET?.trim();
  if (!secret) return false;
  const given = Buffer.from(req.headers.get("x-bot-secret") ?? "");
  const expected = Buffer.from(secret);
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");

/** Every refusal answers 409 with its code: the caller tells a refusal from a broken connection by the status. */
const refuse = (body: { error: string }) => NextResponse.json(body, { status: 409 });

async function checkImei(raw: unknown) {
  const luhn = validateImeiLuhn(str(raw, 32));
  if (!luhn.isValid) return null;
  const { data: records } = await findActiveApprovedRecordsByImei(luhn.normalized);
  const tac = decodeTac(luhn.normalized);
  return {
    imei: luhn.normalized,
    model: tac.recognized ? `${tac.brand} ${tac.model}`.trim() : "",
    flag: FLAGS.find((f) => records.some((r) => r.status === f)) ?? null,
  };
}

async function sendCode(phone12: string, code: string, purpose: "HANDOVER" | "TRANSFER"): Promise<NextResponse> {
  try {
    await sendSms(phone12, otpMessage(code, purpose));
  } catch (err) {
    console.error("[internal/stock] sms failed", err instanceof Error ? err.message : err);
    return refuse({ error: "SMS_FAILED" });
  }
  return NextResponse.json({ masked: maskPhone(phone12) });
}

/**
 * Internal, for NasiyaGuard's stock page: what an IMEI is, the store's wallet, the fee for a phone leaving the stock,
 * and registering a sold phone to its buyer. The store is always `webUserId`, which NasiyaGuard takes from its own DB.
 */
export async function POST(req: NextRequest) {
  if (!isAuthorized(req)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;

  if (body?.action === "check") {
    const imeis = Array.isArray(body.imeis) ? body.imeis.slice(0, MAX_IMEIS) : [];
    return NextResponse.json({ phones: (await Promise.all(imeis.map(checkImei))).filter(Boolean) });
  }

  const store = await walletOwner(str(body?.webUserId, 64));
  if (!store) return refuse({ error: "NO_ACCOUNT" });
  const ref = str(body?.ref, 100);
  const code = str(body?.code, 10);
  const luhn = validateImeiLuhn(str(body?.imei, 32));

  switch (body?.action) {
    case "wallet":
      return NextResponse.json({ price: recordPrice(store.role), balance: store.balance });
    case "charge": {
      if (!ref) break;
      const result = await chargeStockFee(store.id, ref, str(body.note, 200));
      return "error" in result ? refuse(result) : NextResponse.json(result);
    }
    case "refund":
      if (!ref) break;
      return NextResponse.json({ refunded: await refundStockFee(store.id, ref) });
    case "handover-send":
    case "handover-confirm": {
      const phone12 = normalizeUzPhone(str(body.phone, 40));
      const name = str(body.name, HANDOVER_NAME_MAX);
      if (!luhn.isValid) return refuse({ error: "INVALID_IMEI" });
      if (!phone12) return refuse({ error: "INVALID_PHONE" });
      if (name.length < 2) return refuse({ error: "INVALID_NAME" });
      if (body.action === "handover-send") {
        const started = await startHandover(store.id, luhn.normalized, phone12);
        return "error" in started ? refuse(started) : sendCode(phone12, started.code, "HANDOVER");
      }
      if (!ref) break;
      const done = await confirmHandover({ userId: store.id, role: store.role, name: store.name }, { imei: luhn.normalized, phone12, name }, code, Date.now(), ref);
      if ("error" in done) return refuse(done);
      void notifyUser(done.recipientId, `📱 ${store.name} telefonni sizning nomingizga rasmiylashtirdi (IMEI ${luhn.normalized}). IMEGO'dagi "Mening telefonlarim" bo'limida ko'rinadi.`);
      return NextResponse.json({ buyer: `${maskName(name)}, ${maskPhone(phone12)}`, isNewAccount: done.isNewAccount });
    }
    case "release-send": {
      if (!luhn.isValid) return refuse({ error: "INVALID_IMEI" });
      const started = await startRelease(store.id, luhn.normalized);
      return "error" in started ? refuse(started) : sendCode(started.phone12, started.code, "TRANSFER");
    }
    case "release": {
      if (!ref) break;
      if (!luhn.isValid) return refuse({ error: "INVALID_IMEI" });
      const state = await releasePhone(store.id, luhn.normalized, code);
      if (typeof state === "object") return refuse(state);
      // While the phone stays registered to the buyer, that service was delivered: its fee is not given back.
      return NextResponse.json({ isFree: state === "FREE", refunded: state === "FREE" ? await refundStockFee(store.id, ref) : 0 });
    }
  }
  return NextResponse.json({ error: "BAD_REQUEST" }, { status: 400 });
}
