import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { listOpenDisputes } from "@/lib/disputes";

export async function GET() {
  const session = await getCurrentSession();
  if (!session || session.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const { data } = await listOpenDisputes();
  return NextResponse.json({ disputes: data });
}
