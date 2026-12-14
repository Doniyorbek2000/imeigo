import { NextRequest, NextResponse } from "next/server";
import { applyLostAction, type LostAction } from "@/lib/lost-verified";
import { LOST_COOKIE, phonesView, readLostProof, storeForMode } from "../shared";

const ACTIONS = new Set<LostAction>(["STOLEN", "LOST", "FOUND"]);

/** Changes one linked phone's status with the proof cookie. Body: { phoneId, action } */
export async function POST(request: NextRequest) {
  const proof = await readLostProof(request.cookies.get(LOST_COOKIE)?.value);
  if (!proof) return NextResponse.json({ error: "EXPIRED" }, { status: 401 });
  const store = await storeForMode(proof.by);
  if (store instanceof NextResponse) return store;
  if (store && store.id !== proof.storeId) return NextResponse.json({ error: "STORE_ONLY" }, { status: 403 });

  const body = (await request.json().catch(() => null)) as { phoneId?: unknown; action?: unknown } | null;
  const phoneId = typeof body?.phoneId === "string" ? body.phoneId : "";
  const action = body?.action as LostAction;
  if (!phoneId || !ACTIONS.has(action)) return NextResponse.json({ error: "BAD_REQUEST" }, { status: 400 });

  const outcome = await applyLostAction({ phone12: proof.phone12, phoneId, action, store });
  if (outcome === "NOT_LINKED") return NextResponse.json({ error: "NOT_LINKED" }, { status: 404 });
  return NextResponse.json({ outcome, phones: await phonesView(proof.phone12) });
}
