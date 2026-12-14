import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";

/** The admin's session, or a 403 response to return as is. */
export async function requireAdmin() {
  const session = await getCurrentSession();
  if (!session || session.role !== "ADMIN") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  return session;
}
