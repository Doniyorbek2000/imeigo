import { NextRequest } from "next/server";
import { gatewaySecret } from "@/lib/gateway";
import { handleClickWebhook } from "@/lib/click-webhook";

/** Platform-wide Click service (CLICK_SECRET_KEY). Stores with their own service use /api/webhooks/click/<storeId>. */
export async function POST(req: NextRequest) {
  return handleClickWebhook(req, gatewaySecret("CLICK_SECRET_KEY"));
}
