import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { readApproval, requestAdminApproval } from "@/lib/admin-approval";

/** Constant-time check of the shared MDM_BOT_SECRET; off when it is unset. */
function isAuthorized(req: NextRequest): boolean {
  const secret = process.env.MDM_BOT_SECRET?.trim();
  if (!secret) return false;
  const given = Buffer.from(req.headers.get("x-bot-secret") ?? "");
  const expected = Buffer.from(secret);
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");

/**
 * Internal: the MDM app's super admin sign-in uses the same Telegram approval as the web admin.
 * {action:"start", login, ip, userAgent, payload} → {id}; {action:"poll", id} → {status, payload?}.
 */
export async function POST(req: NextRequest) {
  if (!isAuthorized(req)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;

  if (body?.action === "start") {
    const id = await requestAdminApproval(
      { panel: "mdm", login: str(body.login, 120), ip: str(body.ip, 64), userAgent: str(body.userAgent, 300) },
      body.payload ?? null,
    );
    return id ? NextResponse.json({ id }) : NextResponse.json({ error: "not sent" }, { status: 503 });
  }
  if (body?.action === "poll") return NextResponse.json(readApproval("mdm", str(body.id, 64)));
  return NextResponse.json({ error: "action" }, { status: 400 });
}
