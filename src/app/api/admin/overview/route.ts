import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { getAdminOverview } from "@/lib/store";

export async function GET() {
  const session = await getCurrentSession();
  if (!session || session.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { data, backend } = await getAdminOverview();
  return NextResponse.json({ ...data, backend });
}
