import { NextResponse } from "next/server";
import { getPromos, PROMO_AUDIENCES, setPromo, type PromoAudience } from "@/lib/promo";
import { requireAdmin } from "../require-admin";

/** The top-up promotion percents: { USER, PARTNER }. */
export async function GET() {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;
  return NextResponse.json(await getPromos());
}

/** Body: { audience: "USER" | "PARTNER", percent: 0..100 }. 0 ends the promotion for that audience. */
export async function POST(request: Request) {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;
  const body = (await request.json().catch(() => null)) as { audience?: unknown; percent?: unknown } | null;
  const audience = body?.audience as PromoAudience;
  if (!PROMO_AUDIENCES.includes(audience) || !(await setPromo(audience, Number(body?.percent), session.name))) {
    return NextResponse.json({ error: "BAD_PROMO" }, { status: 400 });
  }
  return NextResponse.json(await getPromos());
}
