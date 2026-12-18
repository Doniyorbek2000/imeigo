import { NextRequest } from "next/server";
import { handleClickWebhook } from "@/lib/click-webhook";
import { getStoreGateway } from "@/lib/store-gateway";

/** A store's own Click service: checked with that store's secret, pays only that store's devices. */
export async function POST(req: NextRequest, context: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await context.params;
  const gateway = /^[\w-]{1,64}$/.test(storeId) ? await getStoreGateway(storeId) : null;
  return handleClickWebhook(req, { secret: gateway?.clickSecretKey ?? null, demo: false }, storeId);
}
