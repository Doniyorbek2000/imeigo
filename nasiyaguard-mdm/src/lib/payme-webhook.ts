import { NextRequest, NextResponse } from "next/server";
import {
  findDeviceByImei,
  findDeviceById,
  getGatewayTx,
  issueCommand,
  listGatewayTxs,
  markPaymentPaid,
  saveGatewayTx,
  transitionGatewayTx,
  StoredDevice,
  StoredGatewayTx,
} from "@/lib/store";
import { safeEqual } from "@/lib/gateway";
import { pushCommand } from "@/lib/push";

/**
 * Payme Merchant API (JSON-RPC 2.0). Docs: https://developer.help.paycom.uz/
 * account.imei identifies the device; amounts arrive in tiyin (1/100 UZS).
 * A performed payment is applied once and auto-unlocks a locked device.
 */

const TX_TIMEOUT_MS = 12 * 60 * 60 * 1000;

type RpcParams = Record<string, unknown>;
type RpcError = { error: { code: number; message: string; data?: string } };
type RpcResult = { result: unknown } | RpcError;

const err = (code: number, message: string, data?: string): RpcError => ({
  error: { code, message, ...(data ? { data } : {}) },
});

/** storeId: the merchant is that store's own, so it may only take payments for that store's devices. */
type Scope = { storeId?: string };

async function resolveAccount(params: RpcParams, scope: Scope): Promise<StoredDevice | RpcError> {
  const account = params.account as Record<string, unknown> | undefined;
  const imei = typeof account?.imei === "string" ? account.imei.replace(/\D/g, "") : "";
  const device = imei ? await findDeviceByImei(imei) : null;
  if (!device || (scope.storeId && device.storeId !== scope.storeId)) return err(-31050, "Qurilma topilmadi", "imei");
  // Tiyin, in whole so'm only: amounts are stored as Int so'm.
  const tiyin = Number(params.amount);
  const amountUzs = tiyin / 100;
  const remaining = device.totalDebt - device.paidAmount;
  if (!Number.isInteger(tiyin) || tiyin % 100 !== 0 || amountUzs <= 0 || amountUzs > remaining) {
    return err(-31001, "Noto'g'ri summa");
  }
  return device;
}

function txView(tx: StoredGatewayTx) {
  const ms = (iso: string | null) => (iso ? new Date(iso).getTime() : 0);
  return {
    create_time: ms(tx.createTime),
    perform_time: ms(tx.performTime),
    cancel_time: ms(tx.cancelTime),
    transaction: tx.id,
    state: tx.state,
    reason: tx.reason,
  };
}

/** Queues UNLOCK and wakes the phone now (FCM/APNs) instead of waiting for its next poll. */
async function unlockAndPush(device: StoredDevice, issuedBy: string): Promise<void> {
  const log = await issueCommand({ deviceId: device.id, command: "UNLOCK", issuedBy });
  if (log) void pushCommand(device, "UNLOCK", log.id).catch((e) => console.error("[webhooks/payme] push failed", e));
}

/** A transaction only exists for a store's endpoint when it is for one of that store's devices. */
async function scopedTx(txId: string, scope: Scope): Promise<StoredGatewayTx | null> {
  const tx = await getGatewayTx(txId);
  if (!tx || !scope.storeId) return tx;
  return (await findDeviceById(tx.deviceId))?.storeId === scope.storeId ? tx : null;
}

async function handle(method: string, params: RpcParams, scope: Scope): Promise<RpcResult> {
  const txId = `PAYME:${String(params.id ?? "")}`;

  switch (method) {
    case "CheckPerformTransaction": {
      const device = await resolveAccount(params, scope);
      return "error" in device ? device : { result: { allow: true } };
    }

    case "CreateTransaction": {
      const existing = await scopedTx(txId, scope);
      if (existing) {
        if (existing.state !== 1) return err(-31008, "Tranzaksiyani bajarib bo'lmaydi");
        return { result: txView(existing) };
      }
      const device = await resolveAccount(params, scope);
      if ("error" in device) return device;
      const tx = await saveGatewayTx({
        id: txId,
        provider: "PAYME",
        deviceId: device.id,
        amount: Number(params.amount) / 100,
        state: 1,
        reason: null,
        createTime: new Date().toISOString(),
        performTime: null,
        cancelTime: null,
      });
      return { result: txView(tx) };
    }

    case "PerformTransaction": {
      const tx = await scopedTx(txId, scope);
      if (!tx) return err(-31003, "Tranzaksiya topilmadi");
      if (tx.state === 2) return { result: txView(tx) };
      if (tx.state !== 1) return err(-31008, "Tranzaksiyani bajarib bo'lmaydi");
      if (Date.now() - new Date(tx.createTime).getTime() > TX_TIMEOUT_MS) {
        await transitionGatewayTx(tx.id, 1, { state: -1, reason: 4, cancelTime: new Date().toISOString() });
        return err(-31008, "Tranzaksiya muddati o'tgan");
      }

      // Claim 1 -> 2 first: a Cancel racing this call now fails instead of cancelling a credited payment.
      const done = await transitionGatewayTx(tx.id, 1, { state: 2, performTime: new Date().toISOString() });
      if (!done) {
        const now = await scopedTx(txId, scope);
        return now?.state === 2 ? { result: txView(now) } : err(-31008, "Tranzaksiyani bajarib bo'lmaydi");
      }
      const reopen = () => transitionGatewayTx(tx.id, 2, { state: 1, performTime: null });
      const before = await findDeviceById(tx.deviceId);
      let payment: Awaited<ReturnType<typeof markPaymentPaid>>;
      try {
        payment = await markPaymentPaid({ transactionId: tx.id, deviceId: tx.deviceId, amount: tx.amount, provider: "PAYME" });
      } catch (e) {
        await reopen(); // Payme retries Perform; the money was not booked
        throw e;
      }
      if (payment.outcome === "DEVICE_NOT_FOUND") {
        await reopen();
        return err(-31050, "Qurilma topilmadi", "imei");
      }
      if (before?.status === "LOCKED") await unlockAndPush(before, "payme-webhook");
      return { result: txView(done) };
    }

    case "CancelTransaction": {
      const tx = await scopedTx(txId, scope);
      if (!tx) return err(-31003, "Tranzaksiya topilmadi");
      if (tx.state === 2) return err(-31007, "Bajarilgan to'lovni bekor qilib bo'lmaydi");
      if (tx.state < 0) return { result: txView(tx) };
      const cancelled = await transitionGatewayTx(tx.id, 1, {
        state: -1,
        reason: Number(params.reason) || null,
        cancelTime: new Date().toISOString(),
      });
      if (!cancelled) return err(-31007, "Bajarilgan to'lovni bekor qilib bo'lmaydi"); // a Perform won the race
      return { result: txView(cancelled) };
    }

    case "CheckTransaction": {
      const tx = await scopedTx(txId, scope);
      return tx ? { result: txView(tx) } : err(-31003, "Tranzaksiya topilmadi");
    }

    case "GetStatement": {
      const from = Number(params.from);
      const to = Number(params.to);
      if (!Number.isFinite(from) || !Number.isFinite(to)) return err(-32600, "from/to");
      const txs = await listGatewayTxs("PAYME", from, to, scope.storeId);
      return {
        result: {
          transactions: txs.map((t) => ({
            id: t.id.replace(/^PAYME:/, ""),
            time: new Date(t.createTime).getTime(),
            amount: t.amount * 100,
            account: { imei: t.imei ?? "" },
            ...txView(t),
          })),
        },
      };
    }

    default:
      return err(-32601, "Metod topilmadi");
  }
}

/**
 * One Payme endpoint. `auth` is the merchant key to check (null = refuse; demo = no check, dev only);
 * `scope.storeId` is set for a store's own merchant (/api/webhooks/payme/<storeId>).
 */
export async function handlePaymeWebhook(req: NextRequest, auth: { secret: string | null; demo: boolean }, scope: Scope = {}) {
  let id: unknown = null;
  try {
    const body = (await req.json()) as { method?: unknown; params?: RpcParams; id?: unknown };
    id = body.id ?? null;

    const { secret, demo } = auth;
    const expected = secret ? `Basic ${Buffer.from(`Paycom:${secret}`).toString("base64")}` : null;
    const header = req.headers.get("authorization") ?? "";
    if (!demo && (!expected || !safeEqual(header, expected))) {
      return NextResponse.json({ jsonrpc: "2.0", id, ...err(-32504, "Ruxsat yo'q") });
    }

    const method = typeof body.method === "string" ? body.method : "";
    const out = await handle(method, body.params ?? {}, scope);
    return NextResponse.json({ jsonrpc: "2.0", id, ...out });
  } catch (e) {
    console.error("[webhooks/payme]", e);
    return NextResponse.json({ jsonrpc: "2.0", id, ...err(-32400, "Server xatosi") });
  }
}
