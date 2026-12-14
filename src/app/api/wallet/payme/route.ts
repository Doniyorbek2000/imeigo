import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { TOPUP_MAX, TOPUP_MIN } from "@/lib/wallet";
import { isPaymeWalletConfigured, paymeCheckoutUrl } from "@/lib/wallet-payme";

/** Payme checkout link for a top-up. Body: { amount } in so'm. */
export async function POST(request: NextRequest) {
  const session = await getCurrentSession();
  if (!session || session.role === "ADMIN") return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const limited = rateLimit(request, "wallet-payme", 20, 60 * 60 * 1000);
  if (limited) return limited;
  if (!isPaymeWalletConfigured()) return NextResponse.json({ error: "PAYME_UNAVAILABLE" }, { status: 503 });
  const body = (await request.json().catch(() => null)) as { amount?: unknown } | null;
  const amount = Number(body?.amount);
  if (!Number.isInteger(amount) || amount < TOPUP_MIN || amount > TOPUP_MAX) return NextResponse.json({ error: "BAD_AMOUNT" }, { status: 400 });
  const origin = process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://imei.temdon.uz";
  return NextResponse.json({ url: paymeCheckoutUrl(session.userId, amount, `${origin}/wallet`) });
}
