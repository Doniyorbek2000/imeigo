import { NextRequest, NextResponse } from "next/server";
import { getMdmSession } from "@/lib/auth";
import { MAX_AUTO_LOCK_DAYS } from "@/lib/auto-lock";
import { updateStore } from "@/lib/store";

/** PATCH { days: 1..30 | null } — lock phones by themselves this many days after a missed payment; null turns it off. */
export async function PATCH(req: NextRequest) {
  const session = await getMdmSession(req);
  if (session?.role !== "STORE_ADMIN" || !session.storeId) {
    return NextResponse.json({ error: "Avtorizatsiya talab qilinadi" }, { status: 401 });
  }
  const body = (await req.json().catch(() => null)) as { days?: unknown } | null;
  const days = body?.days;
  const isValid = days === null || (Number.isInteger(days) && (days as number) >= 1 && (days as number) <= MAX_AUTO_LOCK_DAYS);
  if (!isValid) {
    return NextResponse.json({ error: `Kun 1 dan ${MAX_AUTO_LOCK_DAYS} gacha bo'lsin` }, { status: 400 });
  }
  const store = await updateStore(session.storeId, { autoLockDays: days as number | null });
  if (!store) return NextResponse.json({ error: "Do'kon topilmadi" }, { status: 404 });
  return NextResponse.json({ autoLockDays: store.autoLockDays ?? null });
}
