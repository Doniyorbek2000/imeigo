import { NextRequest, NextResponse } from "next/server";
import { deletePushToken, savePushToken } from "@/lib/push";
import { requireSession } from "../my-phones/session";

const PLATFORMS = new Set(["android", "ios"]);
// FCM tokens are ~150-200 chars; the bounds only keep junk out of the table.
const isToken = (v: unknown): v is string => typeof v === "string" && v.length >= 20 && v.length <= 4096;

/** The store app saves its push token for the signed-in user ({ token, platform }). */
export async function POST(request: NextRequest) {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const body = (await request.json().catch(() => null)) as { token?: unknown; platform?: unknown } | null;
  if (!isToken(body?.token) || typeof body.platform !== "string" || !PLATFORMS.has(body.platform)) {
    return NextResponse.json({ error: "INVALID" }, { status: 400 });
  }
  await savePushToken(session.userId, body.token, body.platform);
  return NextResponse.json({ success: true });
}

/** Sign-out on the phone: stop this user's pushes there ({ token }). */
export async function DELETE(request: NextRequest) {
  const session = await requireSession();
  if (session instanceof NextResponse) return session;
  const body = (await request.json().catch(() => null)) as { token?: unknown } | null;
  if (!isToken(body?.token)) return NextResponse.json({ error: "INVALID" }, { status: 400 });
  await deletePushToken(session.userId, body.token);
  return NextResponse.json({ success: true });
}
