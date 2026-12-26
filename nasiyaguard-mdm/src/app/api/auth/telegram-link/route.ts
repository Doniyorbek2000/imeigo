import { NextRequest, NextResponse } from "next/server";
import { getMdmSession } from "@/lib/auth";
import { createMdmLinkToken } from "@/lib/bot-bridge";

/** One-time deep link that binds the panel user's Telegram chat to the IMEGO bot (debtors, lock/unlock, payments). */
export async function POST(req: NextRequest) {
  const session = await getMdmSession(req);
  if (!session) return NextResponse.json({ error: "Avtorizatsiya talab qilinadi" }, { status: 401 });
  if (session.role !== "STORE_ADMIN" && session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Bot faqat do'kon egasi uchun" }, { status: 403 });
  }
  if (!process.env.MDM_BOT_SECRET?.trim()) {
    return NextResponse.json({ error: "Telegram bot hali ulanmagan" }, { status: 503 });
  }
  const token = await createMdmLinkToken(session.userId);
  const bot = process.env.TELEGRAM_BOT_USERNAME?.trim() || "imego_uzbot";
  return NextResponse.json({ url: `https://t.me/${bot}?start=m_${token}` }, { headers: { "Cache-Control": "no-store" } });
}
