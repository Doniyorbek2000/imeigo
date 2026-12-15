import type { MdmSession } from "./auth";

/**
 * Super admin sign-in asks the IMEI web app (it runs the Telegram bot) for the admin chat's approval:
 * POST {WEB_INTERNAL_URL}/api/internal/admin-approval with the shared MDM_BOT_SECRET.
 */

const TIMEOUT_MS = 8000;

async function callWeb(body: Record<string, unknown>): Promise<Record<string, unknown> | null> {
  const secret = process.env.MDM_BOT_SECRET?.trim();
  if (!secret) return null;
  const base = (process.env.WEB_INTERNAL_URL || "http://127.0.0.1:3030").replace(/\/$/, "");
  try {
    const res = await fetch(`${base}/api/internal/admin-approval`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-bot-secret": secret },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    if (!res.ok) {
      console.error("[admin-approval]", body.action, res.status);
      return null;
    }
    return (await res.json()) as Record<string, unknown>;
  } catch (err) {
    console.error("[admin-approval]", body.action, err instanceof Error ? err.message : err);
    return null;
  }
}

/** Sends the Telegram request; the browser's poll id, or null when it could not be sent. */
export async function startSuperAdminApproval(session: MdmSession, ip: string, userAgent: string): Promise<string | null> {
  const res = await callWeb({ action: "start", login: session.email, ip, userAgent, payload: session });
  return typeof res?.id === "string" ? res.id : null;
}

export type PollResult = { status: "PENDING" | "DENIED" | "EXPIRED" } | { status: "APPROVED"; session: MdmSession } | null;

/** Null when the web app did not answer (the browser just polls again). */
export async function pollSuperAdminApproval(id: string): Promise<PollResult> {
  const res = await callWeb({ action: "poll", id });
  if (!res) return null;
  if (res.status === "APPROVED") {
    const p = res.payload as Partial<MdmSession> | null;
    // Only a super admin request can come back here; anything else is refused.
    if (!p || p.role !== "SUPER_ADMIN" || typeof p.userId !== "string" || typeof p.email !== "string") return { status: "EXPIRED" };
    return { status: "APPROVED", session: { userId: p.userId, email: p.email, role: "SUPER_ADMIN", storeId: p.storeId ?? null } };
  }
  return res.status === "PENDING" || res.status === "DENIED" ? { status: res.status } : { status: "EXPIRED" };
}
