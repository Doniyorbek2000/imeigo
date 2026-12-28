import { NextRequest, NextResponse } from "next/server";
import { requireStore } from "@/lib/access";
import { addLead, LEAD_SOURCES, LEAD_STAGES, listCustomers, listLeads, updateLead, type LeadStage } from "@/lib/leads";
import { normalizeUzPhone } from "@/lib/new-store";
import { ShopError } from "@/lib/shop";
import { getStoreById } from "@/lib/store";

const MAX_NAME = 80;
const MAX_NOTE = 500;
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

function failure(err: unknown): NextResponse {
  if (err instanceof ShopError) return NextResponse.json({ error: err.message }, { status: 409 });
  console.error("[leads]", err);
  return NextResponse.json({ error: "Server xatosi" }, { status: 500 });
}

export async function GET(req: NextRequest) {
  const access = await requireStore(req, "SELL");
  if (access instanceof NextResponse) return access;
  try {
    const [leads, customers, store] = await Promise.all([listLeads(access.storeId), listCustomers(access.storeId), getStoreById(access.storeId)]);
    return NextResponse.json({ leads, customers, storeId: access.storeId, storeName: store?.name ?? "", role: access.role, email: access.email });
  } catch (err) {
    return failure(err);
  }
}

/** POST { action: "add", name, phone, source, note } | { action: "update", id, stage?, note? } */
export async function POST(req: NextRequest) {
  const access = await requireStore(req, "SELL");
  if (access instanceof NextResponse) return access;
  const body = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  try {
    if (body.action === "add") {
      const name = text(body.name, MAX_NAME);
      const phone = normalizeUzPhone(text(body.phone, 32));
      const source = LEAD_SOURCES.find((s) => s === body.source);
      if (!name) throw new ShopError("Ismini kiriting");
      if (!phone) throw new ShopError("Telefon raqam noto'g'ri (+998 XX XXX XX XX)");
      if (!source) throw new ShopError("Manbani tanlang");
      const isNew = await addLead({ storeId: access.storeId, name, phone, source, note: text(body.note, MAX_NOTE) });
      return NextResponse.json({ ok: true, isNew }, { status: 201 });
    }
    if (body.action === "update") {
      const stage = LEAD_STAGES.find((s) => s === body.stage);
      if (body.stage !== undefined && !stage) throw new ShopError("Bosqich noto'g'ri");
      const note = body.note === undefined ? undefined : text(body.note, MAX_NOTE);
      await updateLead(access.storeId, text(body.id, 64), { stage: stage as LeadStage | undefined, note, author: access.author });
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: "action" }, { status: 400 });
  } catch (err) {
    return failure(err);
  }
}
