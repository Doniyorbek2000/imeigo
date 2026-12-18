import { NextRequest, NextResponse } from "next/server";
import { getMdmSession } from "@/lib/auth";
import { gatewayView, getStoreGateway, setStoreGateway } from "@/lib/store-gateway";

const LABELS: Record<string, string> = {
  paymeMerchantId: "Payme merchant ID (24 belgi)",
  paymeKey: "Payme kaliti",
  clickServiceId: "Click service ID (raqam)",
  clickMerchantId: "Click merchant ID (raqam)",
  clickSecretKey: "Click secret key",
};

async function storeOf(req: NextRequest): Promise<string | null> {
  const session = await getMdmSession(req);
  return session?.role === "STORE_ADMIN" && session.storeId ? session.storeId : null;
}

/** The store's own Payme / Click: which are on, the public ids, and the URLs to set in each merchant cabinet. */
export async function GET(req: NextRequest) {
  const storeId = await storeOf(req);
  if (!storeId) return NextResponse.json({ error: "Avtorizatsiya talab qilinadi" }, { status: 401 });
  const base = (process.env.NEXT_PUBLIC_SERVER_URL || req.nextUrl.origin).replace(/\/$/, "");
  return NextResponse.json({
    ...gatewayView(await getStoreGateway(storeId)),
    paymeUrl: `${base}/api/webhooks/payme/${storeId}`,
    clickUrl: `${base}/api/webhooks/click/${storeId}`,
  });
}

/** Body: any of the five fields; "" clears one, a field left out keeps its value (keys are never sent back). */
export async function PATCH(req: NextRequest) {
  const storeId = await storeOf(req);
  if (!storeId) return NextResponse.json({ error: "Avtorizatsiya talab qilinadi" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Noto'g'ri so'rov" }, { status: 400 });
  const result = await setStoreGateway(storeId, body);
  if (!result.ok) return NextResponse.json({ error: `${LABELS[result.field]} noto'g'ri` }, { status: 400 });
  return NextResponse.json(gatewayView(await getStoreGateway(storeId)));
}
