import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { promoForAccount } from "@/lib/promo";
import { getWallet } from "@/lib/wallet";
import { topupProviders } from "@/lib/wallet-checkout";
import { appleAccountToken } from "@/lib/wallet-apple";

/** The signed-in account's balance, record price, recent wallet history and the live top-up providers. */
export async function GET() {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const [wallet, promo] = await Promise.all([getWallet(session.userId, session.role), promoForAccount(session.userId, session.role)]);
  return NextResponse.json({ ...wallet, providers: topupProviders(), promo, appleAccountToken: appleAccountToken(session.userId) });
}
