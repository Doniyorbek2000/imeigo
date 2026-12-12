import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { deleteOwnRecord } from "@/lib/partner-alerts";

/** A store removes a record it entered by mistake (wrong IMEI). Only its own records. */
export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getCurrentSession();
  if (!session || !session.partnerStoreId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const { data: deleted } = await deleteOwnRecord(id, session.partnerStoreId);
  if (!deleted) {
    return NextResponse.json({ error: "Record not found" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
