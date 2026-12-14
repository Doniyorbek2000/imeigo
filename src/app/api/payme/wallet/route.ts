import { NextRequest, NextResponse } from "next/server";
import { handlePaymeWallet, isPaymeAuthorized, rpcError } from "@/lib/wallet-payme";

/** Payme Merchant API endpoint for wallet top-ups (set this URL in the IMEGO cashbox). */
export async function POST(req: NextRequest) {
  let id: unknown = null;
  try {
    const body = (await req.json()) as { method?: unknown; params?: Record<string, unknown>; id?: unknown };
    id = body.id ?? null;
    if (!isPaymeAuthorized(req.headers.get("authorization"))) {
      return NextResponse.json({ jsonrpc: "2.0", id, ...rpcError(-32504, "Ruxsat yo'q") });
    }
    const out = await handlePaymeWallet(typeof body.method === "string" ? body.method : "", body.params ?? {});
    return NextResponse.json({ jsonrpc: "2.0", id, ...out });
  } catch (err) {
    console.error("[payme/wallet]", err);
    return NextResponse.json({ jsonrpc: "2.0", id, ...rpcError(-32400, "Server xatosi") });
  }
}
