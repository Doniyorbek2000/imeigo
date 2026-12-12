import { NextResponse } from "next/server";
import { findOwnedPhone, markOwnedPhoneFound } from "@/lib/owner";
import { requireSession } from "../../session";

type Params = { params: Promise<{ id: string }> };

/** Owner got the phone back: the report disappears from public checks. */
export async function POST(_request: Request, { params }: Params) {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const { data: phone } = await findOwnedPhone(session.userId, (await params).id);
  if (!phone) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  if (!(await markOwnedPhoneFound(phone))) return NextResponse.json({ error: "NO_REPORT" }, { status: 409 });
  return NextResponse.json({ ok: true });
}
