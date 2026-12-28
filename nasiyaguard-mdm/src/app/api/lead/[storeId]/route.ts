import { NextRequest, NextResponse } from "next/server";
import { addLead, formStore } from "@/lib/leads";
import { normalizeUzPhone } from "@/lib/new-store";
import { notifyStoreOwners } from "@/lib/notices";
import { allow, rateLimit } from "@/lib/rate-limit";

const HOUR_MS = 60 * 60 * 1000;
const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** Public: the request form a store links from Instagram or Telegram. { name, phone, note, consent } */
export async function POST(req: NextRequest, { params }: { params: Promise<{ storeId: string }> }) {
  const { storeId } = await params;
  const limited = rateLimit(req, "lead-form", 5, HOUR_MS);
  if (limited) return NextResponse.json({ error: "Juda ko'p ariza yuborildi. Birozdan keyin urinib ko'ring." }, { status: 429 });
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const name = text(body?.name, 80);
  const phone = normalizeUzPhone(text(body?.phone, 32));
  if (!name) return NextResponse.json({ error: "Ismingizni kiriting" }, { status: 400 });
  if (!phone) return NextResponse.json({ error: "Telefon raqam noto'g'ri (+998 XX XXX XX XX)" }, { status: 400 });
  if (body?.consent !== true) return NextResponse.json({ error: "Rozilik belgisini qo'ying" }, { status: 400 });
  try {
    if (!(await formStore(storeId))) return NextResponse.json({ error: "Do'kon topilmadi" }, { status: 404 });
    // One store's form cannot be flooded from many addresses either.
    if (!allow(`lead-store:${storeId}`, 60, HOUR_MS)) return NextResponse.json({ error: "Birozdan keyin urinib ko'ring" }, { status: 429 });
    const note = text(body?.note, 300);
    const isNew = await addLead({ storeId, name, phone, source: "FORM", note });
    if (isNew) void notifyStoreOwners(storeId, `📝 Yangi ariza: ${name}, ${phone}${note ? `\n${note}` : ""}\nPanel: "Mijozlar" sahifasi.`).catch((err) => console.error("[lead] notify", err));
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err) {
    console.error("[lead]", err);
    return NextResponse.json({ error: "Server xatosi" }, { status: 500 });
  }
}
