import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { getWallet } from "@/lib/wallet";
import { isPaymeWalletConfigured } from "@/lib/wallet-payme";

/** The signed-in account's balance, record price and recent wallet history. */
export async function GET() {
  const session = await getCurrentSession();
  if (!session) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  return NextResponse.json({ ...(await getWallet(session.userId, session.role)), payme: isPaymeWalletConfigured() });
}
