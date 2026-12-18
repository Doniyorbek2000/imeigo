import { NextResponse, type NextRequest } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { redeemPromoCode } from "@/lib/promo-code";
import { rateLimit } from "@/lib/rate-limit";

/** The signed-in account types a promo code. Body: { code }. Each account can use a code once. */
export async function POST(request: NextRequest) {
  // Guessing codes: 10 tries per 10 minutes per address.
  const limited = rateLimit(request, "promo-code", 10, 10 * 60 * 1000);
  if (limited) return limited;
  const session = await getCurrentSession();
  if (!session || session.role === "ADMIN") return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { code?: unknown } | null;
  const result = await redeemPromoCode(session.userId, session.role, typeof body?.code === "string" ? body.code : "");
  return NextResponse.json(result, { status: "error" in result ? 400 : 200 });
}
