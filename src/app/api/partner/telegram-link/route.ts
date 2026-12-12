import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { createTelegramLink } from "@/lib/partner-alerts";

/** Returns a one-time t.me deep link; opening it binds the owner's chat for check alerts. */
export async function POST() {
  const session = await getCurrentSession();
  if (!session || !session.partnerStoreId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const url = await createTelegramLink(session.partnerStoreId);
    if (!url) {
      return NextResponse.json({ error: "TELEGRAM_DISABLED" }, { status: 503 });
    }
    return NextResponse.json({ url });
  } catch (err) {
    console.error("[telegram-link] failed", err);
    return NextResponse.json({ error: "TELEGRAM_UNAVAILABLE" }, { status: 502 });
  }
}
