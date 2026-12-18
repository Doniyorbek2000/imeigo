import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { isMdmBridgeConfigured, mdmCall } from "@/lib/telegram/mdm-client";

/**
 * The signed-in owner's installments from NasiyaGuard: debt left, schedule and pay links to the store's own
 * Payme / Click. Only phone-owner accounts ("tel:…"): their number was checked by SMS when they signed up.
 */
export async function GET() {
  const session = await getCurrentSession();
  const phone12 = session?.email.match(/^tel:(998\d{9})$/)?.[1];
  if (!session || !phone12) return NextResponse.json({ installments: [] });
  if (!isMdmBridgeConfigured()) return NextResponse.json({ installments: [] });
  const res = await mdmCall("buyer", { buyerPhone: `+${phone12}` }, {});
  if (!res) return NextResponse.json({ error: "UNAVAILABLE" }, { status: 503 });
  return NextResponse.json({ installments: res.installments }, { headers: { "Cache-Control": "no-store" } });
}
