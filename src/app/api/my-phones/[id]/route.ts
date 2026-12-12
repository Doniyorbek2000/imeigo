import { NextResponse } from "next/server";
import { deleteOwnedPhone } from "@/lib/owner";
import { requireSession } from "../session";

type Params = { params: Promise<{ id: string }> };

export async function DELETE(_request: Request, { params }: Params) {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const result = await deleteOwnedPhone(session.userId, (await params).id);
  if (result === "NOT_FOUND") return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  if (result === "REPORT_OPEN") return NextResponse.json({ error: "REPORT_OPEN" }, { status: 409 });
  return NextResponse.json({ ok: true });
}
