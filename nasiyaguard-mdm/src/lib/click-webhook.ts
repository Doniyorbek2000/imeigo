import { NextRequest, NextResponse } from "next/server";
import * as crypto from "crypto";
import { findDeviceByImei, issueCommand, markPaymentPaid } from "@/lib/store";
import { safeEqual } from "@/lib/gateway";
import { pushCommand } from "@/lib/push";

/**
 * Click SHOP API (Prepare action=0, Complete action=1). Docs: https://docs.click.uz/
 * merchant_trans_id carries the device IMEI. Complete applies the payment once
 * and auto-unlocks a locked device.
 */

async function readFields(req: NextRequest): Promise<Record<string, string>> {
  const type = req.headers.get("content-type") ?? "";
  if (type.includes("application/json")) {
    const json = (await req.json()) as Record<string, unknown>;
    return Object.fromEntries(Object.entries(json).map(([k, v]) => [k, String(v ?? "")]));
  }
  const form = await req.formData();
  return Object.fromEntries([...form.entries()].map(([k, v]) => [k, String(v)]));
}

function expectedSign(f: Record<string, string>, secret: string): string {
  const prepareId = f.action === "1" ? f.merchant_prepare_id ?? "" : "";
  const raw =
    f.click_trans_id + f.service_id + secret + f.merchant_trans_id + prepareId +
    f.amount + f.action + f.sign_time;
  return crypto.createHash("md5").update(raw).digest("hex");
}

/**
 * One Click endpoint. `auth` is the secret to check (null = refuse; demo = no check, dev only);
 * `storeId` is set for a store's own merchant (/api/webhooks/click/<storeId>): only its devices are payable.
 */
export async function handleClickWebhook(req: NextRequest, auth: { secret: string | null; demo: boolean }, storeId?: string) {
  try {
    const f = await readFields(req);
    const reply = (error: number, error_note: string, extra: Record<string, unknown> = {}) =>
      NextResponse.json({
        click_trans_id: f.click_trans_id,
        merchant_trans_id: f.merchant_trans_id,
        error,
        error_note,
        ...extra,
      });

    const { secret, demo } = auth;
    if (!demo && (!secret || !safeEqual(expectedSign(f, secret), f.sign_string ?? ""))) {
      return reply(-1, "SIGN CHECK FAILED");
    }

    const device = await findDeviceByImei((f.merchant_trans_id ?? "").replace(/\D/g, ""));
    if (!device || (storeId && device.storeId !== storeId)) return reply(-5, "Qurilma topilmadi");

    const amount = Number(f.amount);
    // Whole so'm only: amounts are stored as Int.
    if (!Number.isInteger(amount) || amount <= 0) return reply(-2, "Noto'g'ri summa");

    if (f.action === "0") {
      // Amount vs remaining debt is checked at Prepare; Complete is signed over the same amount.
      if (amount > device.totalDebt - device.paidAmount) return reply(-2, "Noto'g'ri summa");
      return reply(0, "Success", { merchant_prepare_id: f.click_trans_id });
    }
    if (f.action !== "1") return reply(-3, "Action not found");

    // Click reports a failed/cancelled payment with a negative error.
    if (Number(f.error) < 0) return reply(-9, "Transaction cancelled");

    const payment = await markPaymentPaid({
      transactionId: `CLICK:${f.click_trans_id}`,
      deviceId: device.id,
      amount,
      provider: "CLICK",
    });
    if (payment.outcome === "DUPLICATE") return reply(-4, "Already paid");
    if (payment.outcome === "DEVICE_NOT_FOUND") return reply(-5, "Qurilma topilmadi");
    // Paid meanwhile through Payme or in cash: Click gives the money back.
    if (payment.outcome === "EXCEEDS_DEBT") return reply(-2, "Noto'g'ri summa");

    if (device.status === "LOCKED") {
      const log = await issueCommand({ deviceId: device.id, command: "UNLOCK", issuedBy: "click-webhook" });
      // Wake the phone now (FCM/APNs) instead of waiting for its next poll.
      if (log) void pushCommand(device, "UNLOCK", log.id).catch((e) => console.error("[webhooks/click] push failed", e));
    }
    return reply(0, "Success", { merchant_confirm_id: f.click_trans_id });
  } catch (err) {
    console.error("[webhooks/click]", err);
    return NextResponse.json({ error: -7, error_note: "Server error" });
  }
}
