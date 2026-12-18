import { NextResponse } from "next/server";
import { createPromoCode, listPromoCodes, normalizeCode, parsePromoCodeInput, setPromoCodeActive } from "@/lib/promo-code";
import { requireAdmin } from "../require-admin";

export async function GET() {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;
  return NextResponse.json(await listPromoCodes());
}

/** New code. Body: { code, kind: "AMOUNT" | "PERCENT", value, audience?, maxUses?, expiresAt? }. */
export async function POST(request: Request) {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;
  const input = parsePromoCodeInput((await request.json().catch(() => null)) as Record<string, unknown> | null);
  if ("error" in input) return NextResponse.json(input, { status: 400 });
  if (!(await createPromoCode(input, session.name))) return NextResponse.json({ error: "CODE_TAKEN" }, { status: 409 });
  return NextResponse.json(await listPromoCodes());
}

/** Switch a code on or off. Body: { code, active }. */
export async function PATCH(request: Request) {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;
  const body = (await request.json().catch(() => null)) as { code?: unknown; active?: unknown } | null;
  if (typeof body?.active !== "boolean" || !(await setPromoCodeActive(normalizeCode(body.code), body.active))) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }
  return NextResponse.json(await listPromoCodes());
}
