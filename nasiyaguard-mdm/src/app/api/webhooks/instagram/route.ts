import { NextRequest, NextResponse } from "next/server";
import { instagramConfig, isSignedByMeta, receiveWebhook } from "@/lib/instagram";

/** Meta checks the address once: it sends our verify token and wants its challenge back. */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const config = instagramConfig();
  const isOurs = config !== null && q.get("hub.mode") === "subscribe" && q.get("hub.verify_token") === config.verifyToken;
  return isOurs ? new NextResponse(q.get("hub.challenge") ?? "", { headers: { "Content-Type": "text/plain" } }) : new NextResponse("Forbidden", { status: 403 });
}

export async function POST(req: NextRequest) {
  const raw = await req.text();
  if (!isSignedByMeta(raw, req.headers.get("x-hub-signature-256"))) return new NextResponse("Forbidden", { status: 403 });
  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return new NextResponse("Bad request", { status: 400 });
  }
  try {
    await receiveWebhook(payload);
    return new NextResponse("OK");
  } catch (err) {
    // Not 200: Meta sends it again later, and what was already saved is skipped.
    console.error("[instagram webhook]", err);
    return new NextResponse("Error", { status: 500 });
  }
}
