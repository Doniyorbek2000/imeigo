import { NextRequest, NextResponse } from "next/server";
import { getMdmSession } from "@/lib/auth";
import { collectionRows } from "@/lib/collections";

export async function GET(req: NextRequest) {
  const session = await getMdmSession(req);
  if (session?.role !== "STORE_ADMIN" || !session.storeId) {
    return NextResponse.json({ error: "Avtorizatsiya talab qilinadi" }, { status: 401 });
  }
  return NextResponse.json({ rows: await collectionRows(session.storeId) });
}
