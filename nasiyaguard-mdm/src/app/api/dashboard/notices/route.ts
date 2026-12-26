import { NextRequest, NextResponse } from "next/server";
import { getMdmSession } from "@/lib/auth";
import { updateStore } from "@/lib/store";

/** PATCH { enabled } — automatic reminders to buyers and the daily report to the store. */
export async function PATCH(req: NextRequest) {
  const session = await getMdmSession(req);
  if (session?.role !== "STORE_ADMIN" || !session.storeId) {
    return NextResponse.json({ error: "Avtorizatsiya talab qilinadi" }, { status: 401 });
  }
  const body = (await req.json().catch(() => null)) as { enabled?: unknown } | null;
  if (typeof body?.enabled !== "boolean") return NextResponse.json({ error: "enabled" }, { status: 400 });
  const store = await updateStore(session.storeId, { autoNotices: body.enabled });
  if (!store) return NextResponse.json({ error: "Do'kon topilmadi" }, { status: 404 });
  return NextResponse.json({ autoNotices: store.autoNotices !== false });
}
