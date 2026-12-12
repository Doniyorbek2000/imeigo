import { NextRequest, NextResponse } from "next/server";
import { REPORT_LIMITS, REPORT_STATUSES, type ReportStatus } from "@/lib/community-report";
import { findOwnedPhone, getUserPhone, reportOwnedPhone } from "@/lib/owner";
import { rateLimit } from "@/lib/rate-limit";
import { requireSession } from "../../session";

type Params = { params: Promise<{ id: string }> };

/**
 * Owner reports a saved phone stolen or lost. Body: { status, description, caseNumber?, consent: true }.
 * Same rules and admin review as the public /report form; the owner's account phone is the contact.
 */
export async function POST(request: NextRequest, { params }: Params) {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const limited = rateLimit(request, "community-report", 3, 60 * 60 * 1000);
  if (limited) return limited;

  const { data: phone } = await findOwnedPhone(session.userId, (await params).id);
  if (!phone) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const status = (typeof body?.status === "string" ? body.status : "") as ReportStatus;
  if (!REPORT_STATUSES.includes(status)) return NextResponse.json({ error: "INVALID_STATUS" }, { status: 400 });
  const description = typeof body?.description === "string" ? body.description.trim() : "";
  if (description.length < REPORT_LIMITS.descriptionMin || description.length > REPORT_LIMITS.descriptionMax) {
    return NextResponse.json({ error: "INVALID_DESCRIPTION" }, { status: 400 });
  }
  if (body?.consent !== true) return NextResponse.json({ error: "CONSENT_REQUIRED" }, { status: 400 });
  const caseNumber =
    typeof body?.caseNumber === "string" ? body.caseNumber.trim().slice(0, REPORT_LIMITS.caseMax) || null : null;

  const ownerPhone = await getUserPhone(session.userId);
  const result = await reportOwnedPhone({
    phone,
    ownerPhone,
    userId: session.userId,
    status,
    description,
    caseNumber,
  });
  if (result === "ALREADY_REPORTED") return NextResponse.json({ error: "ALREADY_REPORTED" }, { status: 409 });
  return NextResponse.json({ ok: true }, { status: 201 });
}
