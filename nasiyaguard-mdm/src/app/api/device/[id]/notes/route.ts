import { NextRequest, NextResponse } from "next/server";
import { getMdmSession } from "@/lib/auth";
import { addCollectionNote, COLLECTION_KINDS } from "@/lib/collections";
import { DAY_MS, parseDay, tashkentDayStart } from "@/lib/payment-due";
import { findDeviceById, type CollectionKind } from "@/lib/store";

type Params = { params: Promise<{ id: string }> };

const MAX_TEXT = 500;
const MAX_PROMISE_DAYS = 90;

/** POST { kind, text, promiseDate?: "YYYY-MM-DD" } — what was done about a late payer; PROMISE needs the day. */
export async function POST(req: NextRequest, { params }: Params) {
  const session = await getMdmSession(req);
  if (session?.role !== "STORE_ADMIN" || !session.storeId) {
    return NextResponse.json({ error: "Avtorizatsiya talab qilinadi" }, { status: 401 });
  }
  const device = await findDeviceById((await params).id);
  if (!device || device.storeId !== session.storeId) {
    return NextResponse.json({ error: "Qurilma topilmadi" }, { status: 404 });
  }
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const kind = body?.kind as CollectionKind;
  if (!COLLECTION_KINDS.includes(kind)) return NextResponse.json({ error: "Amal turini tanlang" }, { status: 400 });
  const text = typeof body?.text === "string" ? body.text.trim().slice(0, MAX_TEXT) : "";

  let promiseDate: Date | null = null;
  if (kind === "PROMISE") {
    promiseDate = parseDay(String(body?.promiseDate ?? ""));
    const today = tashkentDayStart(Date.now());
    if (!promiseDate || promiseDate.getTime() < today || promiseDate.getTime() > today + (MAX_PROMISE_DAYS + 1) * DAY_MS) {
      return NextResponse.json({ error: `Va'da kuni bugundan ${MAX_PROMISE_DAYS} kungacha bo'lsin` }, { status: 400 });
    }
  } else if (!text) {
    return NextResponse.json({ error: "Izoh yozing" }, { status: 400 });
  }
  const note = await addCollectionNote({ deviceId: device.id, kind, text, promiseDate, author: session.email });
  return NextResponse.json({ note }, { status: 201 });
}
