import { NextRequest, NextResponse } from "next/server";
import { setMdmSessionCookie } from "@/lib/auth";
import { pollSuperAdminApproval } from "@/lib/admin-approval";
import { rateLimit } from "@/lib/rate-limit";

const POLL_LIMIT = 150;
const POLL_WINDOW_MS = 10 * 60 * 1000;

/**
 * POST /api/auth/login-approval {id} — the sign-in form polls here after a super admin's password step.
 * Once an admin Telegram chat taps "Ruxsat berish" this sets the session cookie (once).
 */
export async function POST(req: NextRequest) {
  const limited = rateLimit(req, "mdm-login-approval", POLL_LIMIT, POLL_WINDOW_MS);
  if (limited) return limited;
  const body = (await req.json().catch(() => null)) as { id?: unknown } | null;
  const id = typeof body?.id === "string" && /^[\w-]{22}$/.test(body.id) ? body.id : null;
  if (!id) return NextResponse.json({ status: "EXPIRED" });

  const result = await pollSuperAdminApproval(id);
  // The web app did not answer: keep the browser waiting rather than failing the sign-in.
  if (!result) return NextResponse.json({ status: "PENDING" });
  if (result.status !== "APPROVED") return NextResponse.json({ status: result.status });

  const { session } = result;
  return setMdmSessionCookie(
    NextResponse.json({ ok: true, status: "APPROVED", user: { id: session.userId, ...session } }),
    session,
    { approved: true },
  );
}
