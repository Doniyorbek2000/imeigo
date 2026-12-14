import { NextResponse } from "next/server";
import { closeFoundReport } from "@/lib/found";
import { requireAdmin } from "../../require-admin";

/** Closes a "found phone" message once the admin has connected the finder and the owner. */
export async function PATCH(_request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;
  const { id } = await context.params;
  return (await closeFoundReport(id)) ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
}
