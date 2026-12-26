import { NextRequest, NextResponse } from "next/server";
import { requireStore } from "@/lib/access";
import { collectionRows } from "@/lib/collections";

export async function GET(req: NextRequest) {
  const session = await requireStore(req, "COLLECT");
  if (session instanceof NextResponse) return session;
  return NextResponse.json({ rows: await collectionRows(session.storeId) });
}
