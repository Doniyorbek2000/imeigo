import { NextRequest, NextResponse } from "next/server";
import {
  findDeviceByImei,
  findDeviceById,
  getGatewayTx,
  issueCommand,
  markPaymentPaid,
  saveGatewayTx,
  StoredDevice,
  StoredGatewayTx,
} from "@/lib/store";
import { gatewaySecret, safeEqual } from "@/lib/gateway";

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

async function resolveAccount(params: RpcParams): Promise<StoredDevice | RpcError> {
  const account = params.account as Record<string, unknown> | undefined;
  const imei = typeof account?.imei === "string" ? account.imei.replace(/\D/g, "") : "";
  const device = imei ? await findDeviceByImei(imei) : null;
  if (!device) return err(-31050, "Qurilma topilmadi", "imei");
  const amountUzs = Number(params.amount) / 100;
  const remaining = device.totalDebt - device.paidAmount;
  if (!Number.isFinite(amountUzs) || amountUzs <= 0 || amountUzs > remaining) {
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

async function handle(method: string, params: RpcParams): Promise<RpcResult> {
  const txId = `PAYME:${String(params.id ?? "")}`;

  switch (method) {
    case "CheckPerformTransaction": {
      const device = await resolveAccount(params);
      return "error" in device ? device : { result: { allow: true } };
    }

    case "CreateTransaction": {
      const existing = await getGatewayTx(txId);
      if (existing) {
        if (existing.state !== 1) return err(-31008, "Tranzaksiyani bajarib bo'lmaydi");
        return { result: txView(existing) };
      }
      const device = await resolveAccount(params);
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
      const tx = await getGatewayTx(txId);
      if (!tx) return err(-31003, "Tranzaksiya topilmadi");
      if (tx.state === 2) return { result: txView(tx) };
      if (tx.state !== 1) return err(-31008, "Tranzaksiyani bajarib bo'lmaydi");
      if (Date.now() - new Date(tx.createTime).getTime() > TX_TIMEOUT_MS) {
        await saveGatewayTx({ ...tx, state: -1, reason: 4, cancelTime: new Date().toISOString() });
        return err(-31008, "Tranzaksiya muddati o'tgan");
      }

      const before = await findDeviceById(tx.deviceId);
      const payment = await markPaymentPaid({
        transactionId: tx.id,
        deviceId: tx.deviceId,
        amount: tx.amount,
        provider: "PAYME",
      });
      if (payment.outcome === "DEVICE_NOT_FOUND") return err(-31050, "Qurilma topilmadi", "imei");
      if (before?.status === "LOCKED") {
        await issueCommand({ deviceId: tx.deviceId, command: "UNLOCK", issuedBy: "payme-webhook" });
      }
      const done = await saveGatewayTx({ ...tx, state: 2, performTime: new Date().toISOString() });
      return { result: txView(done) };
    }

    case "CancelTransaction": {
      const tx = await getGatewayTx(txId);
      if (!tx) return err(-31003, "Tranzaksiya topilmadi");
      if (tx.state === 2) return err(-31007, "Bajarilgan to'lovni bekor qilib bo'lmaydi");
      if (tx.state < 0) return { result: txView(tx) };
      const cancelled = await saveGatewayTx({
        ...tx,
        state: -1,
        reason: Number(params.reason) || null,
        cancelTime: new Date().toISOString(),
      });
      return { result: txView(cancelled) };
    }

    case "CheckTransaction": {
      const tx = await getGatewayTx(txId);
      return tx ? { result: txView(tx) } : err(-31003, "Tranzaksiya topilmadi");
    }

    default:
      return err(-32601, "Metod topilmadi");
  }
}

export async function POST(req: NextRequest) {
  let id: unknown = null;
  try {
    const body = (await req.json()) as { method?: unknown; params?: RpcParams; id?: unknown };
    id = body.id ?? null;

    const { secret, demo } = gatewaySecret("PAYME_SECRET_KEY");
    const expected = secret ? `Basic ${Buffer.from(`Paycom:${secret}`).toString("base64")}` : null;
    const header = req.headers.get("authorization") ?? "";
    if (!demo && (!expected || !safeEqual(header, expected))) {
      return NextResponse.json({ jsonrpc: "2.0", id, ...err(-32504, "Ruxsat yo'q") });
    }

    const method = typeof body.method === "string" ? body.method : "";
    const out = await handle(method, body.params ?? {});
    return NextResponse.json({ jsonrpc: "2.0", id, ...out });
  } catch (e) {
    console.error("[webhooks/payme]", e);
    return NextResponse.json({ jsonrpc: "2.0", id, ...err(-32400, "Server xatosi") });
  }
}
