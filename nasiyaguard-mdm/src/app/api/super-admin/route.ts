import { NextRequest, NextResponse } from "next/server";
import { getMdmSession } from "@/lib/auth";
import { getAdminOverview } from "@/lib/store";

export async function GET(req: NextRequest) {
  const session = await getMdmSession(req);
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Super admin kerak" }, { status: 403 });
  }

  try {
    const overview = await getAdminOverview();
    return NextResponse.json(overview);
  } catch (err) {
    console.error("[super-admin GET]", err);
    return NextResponse.json({ error: "Server xatosi" }, { status: 500 });
  }
}
