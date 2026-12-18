import { NextRequest } from "next/server";
import { handlePaymeWebhook } from "@/lib/payme-webhook";
import { getStoreGateway } from "@/lib/store-gateway";

/** A store's own Payme merchant: checked with that store's key, pays only that store's devices. */
export async function POST(req: NextRequest, context: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await context.params;
  const gateway = /^[\w-]{1,64}$/.test(storeId) ? await getStoreGateway(storeId) : null;
  return handlePaymeWebhook(req, { secret: gateway?.paymeKey ?? null, demo: false }, { storeId });
}
