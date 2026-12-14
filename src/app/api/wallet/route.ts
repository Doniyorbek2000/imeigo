import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { getWallet } from "@/lib/wallet";
import { topupProviders } from "@/lib/wallet-checkout";

/** The signed-in account's balance, record price, recent wallet history and the live top-up providers. */
export async function GET() {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  return NextResponse.json({ ...(await getWallet(session.userId, session.role)), providers: topupProviders() });
}
