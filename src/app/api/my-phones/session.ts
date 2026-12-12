import { NextResponse } from "next/server";
import { getCurrentSession, type SessionPayload } from "@/lib/auth";

/** The signed-in user, or a 401 response to return as-is. Any role may keep its own phones. */
export async function requireSession(): Promise<SessionPayload | NextResponse> {
  const session = await getCurrentSession();
  return session ?? NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
}
