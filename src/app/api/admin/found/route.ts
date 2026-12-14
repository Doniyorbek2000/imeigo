import { NextResponse } from "next/server";
import { listFoundReports } from "@/lib/found";
import { requireAdmin } from "../require-admin";

export async function GET(request: Request) {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;
  const all = new URL(request.url).searchParams.get("status") === "all";
  return NextResponse.json({ reports: await listFoundReports(all ? "ALL" : "OPEN") });
}
