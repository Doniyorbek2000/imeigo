import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { verifyPartner } from "@/lib/telegram/events";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getCurrentSession();
  if (!session || session.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  const body = await request.json().catch(() => ({}));
  if (typeof body?.verified !== "boolean") {
    return NextResponse.json({ error: "verified boolean required" }, { status: 400 });
  }

  const { data } = await verifyPartner(id, body.verified);
  if (!data) {
    return NextResponse.json({ error: "Partner not found" }, { status: 404 });
  }

  return NextResponse.json({ partner: data });
}
