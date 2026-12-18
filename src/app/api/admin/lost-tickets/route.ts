import { NextResponse } from "next/server";
import { listOpenLostTickets } from "@/lib/lost-ticket";
import { requireAdmin } from "../require-admin";

export async function GET() {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;
  return NextResponse.json({ tickets: await listOpenLostTickets() });
}
