import { NextResponse } from "next/server";
import { deleteOwnedPhonePaid, listOwnedPhones, normalizeUzPhone, setOwnedPhoneBackup } from "@/lib/owner";
import { requireSession } from "../session";

type Params = { params: Promise<{ id: string }> };

export async function DELETE(_request: Request, { params }: Params) {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const result = await deleteOwnedPhonePaid(session.userId, session.role, (await params).id);
  if (result === "NOT_FOUND") return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  if (result === "REPORT_OPEN") return NextResponse.json({ error: "REPORT_OPEN" }, { status: 409 });
  if (typeof result === "object") return NextResponse.json(result, { status: 402 });
  return NextResponse.json({ ok: true });
}

/** Changes the second SIM number. Body: { backupPhone }. Required and never the main number, as when adding. */
export async function PATCH(request: Request, { params }: Params) {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const body = (await request.json().catch(() => null)) as { backupPhone?: unknown } | null;
  const raw = typeof body?.backupPhone === "string" ? body.backupPhone.trim().slice(0, 40) : "";
  const backupPhone = normalizeUzPhone(raw);
  if (!backupPhone) return NextResponse.json({ error: "INVALID_BACKUP_PHONE" }, { status: 400 });
  const id = (await params).id;
  const phone = (await listOwnedPhones(session.userId)).data.find((p) => p.id === id);
  if (!phone) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  // The lost-phone code goes here, so it must not be the SIM that stays inside a stolen phone.
  const mainPhone = phone.holderPhone ?? normalizeUzPhone(session.email.replace(/^(?:tel|shop):/, ""));
  if (backupPhone === mainPhone) return NextResponse.json({ error: "SAME_BACKUP_PHONE" }, { status: 400 });
  if (!(await setOwnedPhoneBackup(session.userId, id, backupPhone))) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
