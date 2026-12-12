import { NextRequest, NextResponse } from "next/server";
import { getMdmSession } from "@/lib/auth";
import { updateStore } from "@/lib/store";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getMdmSession(req);
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Super admin kerak" }, { status: 403 });
  }

  const { id } = await params;

  try {
    const body = (await req.json()) as { credits?: unknown; isVerified?: unknown };
    const patch: { licenseCredits?: number; isVerified?: boolean } = {};
    if (body.credits !== undefined) {
      const credits = Number(body.credits);
      if (!Number.isInteger(credits) || credits < 0) {
        return NextResponse.json({ error: "credits manfiy bo'lmagan butun son bo'lishi kerak" }, { status: 400 });
      }
      patch.licenseCredits = credits;
    }
    if (typeof body.isVerified === "boolean") patch.isVerified = body.isVerified;
    if (Object.keys(patch).length === 0) {
      return NextResponse.json({ error: "credits yoki isVerified talab qilinadi" }, { status: 400 });
    }

    const store = await updateStore(id, patch);
    if (!store) {
      return NextResponse.json({ error: "Do'kon topilmadi" }, { status: 404 });
    }
    return NextResponse.json({ ok: true, store });
  } catch (err) {
    console.error("[super-admin/stores PATCH]", err);
    return NextResponse.json({ error: "Server xatosi" }, { status: 500 });
  }
}
