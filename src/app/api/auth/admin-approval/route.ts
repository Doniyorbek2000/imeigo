import { NextRequest, NextResponse } from "next/server";
import { signSessionToken, withSessionCookie, type SessionPayload } from "@/lib/auth";
import { readApproval } from "@/lib/admin-approval";
import { rateLimit } from "@/lib/rate-limit";

const POLL_LIMIT = 150;
const POLL_WINDOW_MS = 10 * 60 * 1000;

/**
 * POST /api/auth/admin-approval {id} — the admin sign-in page polls here after the password step.
 * Once an admin chat taps "Ruxsat berish" this issues the session cookie (once).
 */
export async function POST(request: NextRequest) {
  const limited = rateLimit(request, "admin-approval", POLL_LIMIT, POLL_WINDOW_MS);
  if (limited) return limited;
  const body = (await request.json().catch(() => null)) as { id?: unknown } | null;
  const { status, payload } = readApproval("web", typeof body?.id === "string" ? body.id : "");
  if (status !== "APPROVED") return NextResponse.json({ status }, { headers: { "Cache-Control": "no-store" } });

  const session = payload as SessionPayload;
  return withSessionCookie(
    NextResponse.json({ status, user: { id: session.userId, email: session.email, name: session.name, role: session.role } }),
    await signSessionToken(session, { approved: true }),
  );
}
