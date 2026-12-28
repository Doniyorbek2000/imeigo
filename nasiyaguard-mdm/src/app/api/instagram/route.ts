import { NextRequest, NextResponse } from "next/server";
import { requireStore } from "@/lib/access";
import { can } from "@/lib/access-rules";
import { disconnectAccount, inboxState, openThread, reply } from "@/lib/instagram";
import { ShopError } from "@/lib/shop";

function failure(err: unknown): NextResponse {
  if (err instanceof ShopError) return NextResponse.json({ error: err.message }, { status: 409 });
  console.error("[instagram]", err);
  return NextResponse.json({ error: "Server xatosi" }, { status: 500 });
}

/** The conversation list, or with ?thread= the messages of one. */
export async function GET(req: NextRequest) {
  const access = await requireStore(req, "SELL");
  if (access instanceof NextResponse) return access;
  try {
    const id = req.nextUrl.searchParams.get("thread");
    return NextResponse.json(id ? await openThread(access.storeId, id) : { ...(await inboxState(access.storeId)), isOwner: can(access.role, "OWNER") });
  } catch (err) {
    return failure(err);
  }
}

/** POST { action: "reply", threadId, text } | { action: "disconnect" } */
export async function POST(req: NextRequest) {
  const body = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const access = await requireStore(req, body.action === "reply" ? "SELL" : "OWNER");
  if (access instanceof NextResponse) return access;
  try {
    if (body.action === "disconnect") {
      await disconnectAccount(access.storeId);
      return NextResponse.json({ ok: true });
    }
    const text = typeof body.text === "string" ? body.text.trim() : "";
    if (body.action !== "reply" || !text) return NextResponse.json({ error: "Xabar yozing" }, { status: 400 });
    await reply(access.storeId, String(body.threadId ?? ""), text, access.author);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return failure(err);
  }
}
