import { NextResponse } from "next/server";
import { adminTopUp } from "@/lib/wallet";
import { notifyUser } from "@/lib/telegram/notify";
import { requireAdmin } from "../require-admin";

/** Admin top-up or correction. Body: { userId, amount (so'm, may be negative), note? } */
export async function POST(request: Request) {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;
  const body = (await request.json().catch(() => null)) as { userId?: unknown; amount?: unknown; note?: unknown } | null;
  const userId = typeof body?.userId === "string" ? body.userId : "";
  const note = typeof body?.note === "string" ? body.note.trim().slice(0, 200) || null : null;
  if (!userId) return NextResponse.json({ error: "BAD_USER" }, { status: 400 });
  const result = await adminTopUp(userId, Number(body?.amount), session.name, note);
  if ("error" in result) return NextResponse.json(result, { status: 400 });
  if (!result.ok) return NextResponse.json({ error: "INSUFFICIENT_FUNDS", balance: result.balance }, { status: 409 });
  const amount = Number(body?.amount);
  await notifyUser(userId, `💳 Hamyoningiz ${amount > 0 ? "to'ldirildi" : "tuzatildi"}: ${amount > 0 ? "+" : ""}${amount.toLocaleString("ru-RU")} so'm.\nBalans: ${result.balance.toLocaleString("ru-RU")} so'm.`);
  return NextResponse.json({ ok: true, balance: result.balance });
}
