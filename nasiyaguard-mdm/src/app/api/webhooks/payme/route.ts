import { NextRequest } from "next/server";
import { gatewaySecret } from "@/lib/gateway";
import { handlePaymeWebhook } from "@/lib/payme-webhook";

/** Platform-wide Payme merchant (PAYME_SECRET_KEY). Stores with their own merchant use /api/webhooks/payme/<storeId>. */
export async function POST(req: NextRequest) {
  return handlePaymeWebhook(req, gatewaySecret("PAYME_SECRET_KEY"));
}
