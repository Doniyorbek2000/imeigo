import { NextResponse } from "next/server";
import { deleteOwnedPhone, normalizeUzPhone, setOwnedPhoneBackup } from "@/lib/owner";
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

/** Sets or clears the second SIM number. Body: { backupPhone } ("" clears it). */
export async function PATCH(request: Request, { params }: Params) {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const body = (await request.json().catch(() => null)) as { backupPhone?: unknown } | null;
  const raw = typeof body?.backupPhone === "string" ? body.backupPhone.trim().slice(0, 40) : "";
  const backupPhone = raw ? normalizeUzPhone(raw) : null;
  if (raw && !backupPhone) return NextResponse.json({ error: "INVALID_BACKUP_PHONE" }, { status: 400 });
  if (!(await setOwnedPhoneBackup(session.userId, (await params).id, backupPhone))) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
