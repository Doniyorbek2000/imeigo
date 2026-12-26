import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { ownerLoginKey } from "@/lib/owner";
import { prisma } from "@/lib/prisma";
import { withDb } from "@/lib/store";
import { notifyChat, notifyUser } from "@/lib/telegram/notify";

const MAX_TEXT = 3500; // Telegram takes 4096

/** Constant-time check of the shared MDM_BOT_SECRET; off when it is unset. */
function isAuthorized(req: NextRequest): boolean {
  const secret = process.env.MDM_BOT_SECRET?.trim();
  if (!secret) return false;
  const given = Buffer.from(req.headers.get("x-bot-secret") ?? "");
  const expected = Buffer.from(secret);
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

/**
 * Internal: NasiyaGuard sends a message to a buyer ({phone: "+998…"}), a store account ({webUserId}) or a linked
 * chat ({chatId}). A buyer without an IMEGO account is not an error: `found` is then false.
 */
export async function POST(req: NextRequest) {
  if (!isAuthorized(req)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const text = typeof body?.text === "string" ? body.text.slice(0, MAX_TEXT) : "";
  if (!text) return NextResponse.json({ error: "text" }, { status: 400 });

  if (typeof body?.chatId === "string" && /^-?\d{1,20}$/.test(body.chatId)) {
    await notifyChat(body.chatId, text);
    return NextResponse.json({ found: true });
  }
  if (typeof body?.webUserId === "string") {
    await notifyUser(body.webUserId, text);
    return NextResponse.json({ found: true });
  }
  const phone12 = typeof body?.phone === "string" ? body.phone.match(/^\+(998\d{9})$/)?.[1] : null;
  if (!phone12) return NextResponse.json({ error: "recipient" }, { status: 400 });
  const email = ownerLoginKey(phone12);
  const { data: userId } = await withDb<string | null>(
    async () => (await prisma.user.findUnique({ where: { email }, select: { id: true } }))?.id ?? null,
    (db) => ({ result: db.users.find((u) => u.email === email)?.id ?? null })
  );
  await notifyUser(userId, text);
  return NextResponse.json({ found: Boolean(userId) });
}
