import { NextRequest, NextResponse } from "next/server";
import { storeAccess } from "@/lib/access";
import { getMdmSession } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const session = await getMdmSession(req);
  // A staff login that was switched off is signed out here too.
  if (!session || (session.storeId && !(await storeAccess(session)))) {
    return NextResponse.json({ user: null }, { status: 401 });
  }
  return NextResponse.json({ user: session });
}
