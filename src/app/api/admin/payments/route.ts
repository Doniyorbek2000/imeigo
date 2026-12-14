import { NextResponse } from "next/server";
import { getPaymentsReport } from "@/lib/payments-report";
import { requireAdmin } from "../require-admin";

/** Wallet income for today / 7 / 30 days by provider, provider status and the latest Payme and Click payments. */
export async function GET() {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;
  return NextResponse.json(await getPaymentsReport());
}
