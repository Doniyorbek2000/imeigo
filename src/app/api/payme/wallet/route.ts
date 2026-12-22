import { NextRequest, NextResponse } from "next/server";
import { clientIp } from "@/lib/rate-limit";
import { handlePaymeWallet, isPaymeAuthorized, isPaymeCallerAllowed, rpcError } from "@/lib/wallet-payme";

/**
 * Payme Merchant API endpoint for wallet top-ups (the shared cashbox reaches it through deploy/payme-switch).
 * Payme expects HTTP 200 with "result" or "error" for every call, errors included.
 */
export async function POST(req: NextRequest) {
  let id: unknown = null;
  const answer = (out: object) => NextResponse.json({ jsonrpc: "2.0", id, ...out });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return answer(rpcError(-32700));
  }
  try {
    const rpc = (body && typeof body === "object" ? body : {}) as { method?: unknown; params?: unknown; id?: unknown };
    id = rpc.id ?? null;
    if (!isPaymeCallerAllowed(clientIp(req)) || !isPaymeAuthorized(req.headers.get("authorization"))) return answer(rpcError(-32504));
    if (typeof rpc.method !== "string" || !rpc.params || typeof rpc.params !== "object") return answer(rpcError(-32600));
    return answer(await handlePaymeWallet(rpc.method, rpc.params as Record<string, unknown>));
  } catch (err) {
    console.error("[payme/wallet]", err);
    return answer(rpcError(-32400));
  }
}
