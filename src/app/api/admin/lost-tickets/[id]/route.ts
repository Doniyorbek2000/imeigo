import { NextResponse } from "next/server";
import { validateImeiLuhn } from "@/lib/luhn";
import { closeLostTicket, resolveLostTicket } from "@/lib/lost-ticket";
import { requireAdmin } from "../../require-admin";

/** { imei }: the admin found the IMEI, publish the report. { close: true }: drop the ticket. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;
  const { id } = await params;
  const body = (await request.json().catch(() => null)) as { imei?: unknown; close?: unknown } | null;

  if (body?.close === true) {
    return (await closeLostTicket(id)) ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }
  const luhn = validateImeiLuhn(typeof body?.imei === "string" ? body.imei : "");
  if (!luhn.isValid) return NextResponse.json({ error: "INVALID_IMEI" }, { status: 400 });
  const record = await resolveLostTicket(id, luhn.normalized, session.name);
  return record ? NextResponse.json({ ok: true, recordId: record.id }) : NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
}
