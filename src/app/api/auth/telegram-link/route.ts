import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { botApi } from "@/lib/partner-alerts";
import { createUserLinkToken, USER_LINK_PREFIX } from "@/lib/telegram/accounts";

/** One-time t.me deep link that binds the signed-in account (any role) to the IMEGO bot. */
export async function POST() {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const api = botApi();
  if (!api) return NextResponse.json({ error: "TELEGRAM_DISABLED" }, { status: 503 });
  try {
    const [token, me] = await Promise.all([createUserLinkToken(session.userId), api.getMe()]);
    return NextResponse.json({ url: `https://t.me/${me.username}?start=${USER_LINK_PREFIX}${token}` }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[telegram-link] failed", err);
    return NextResponse.json({ error: "TELEGRAM_UNAVAILABLE" }, { status: 502 });
  }
}
