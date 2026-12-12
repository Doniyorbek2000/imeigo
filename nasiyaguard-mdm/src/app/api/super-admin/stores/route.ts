import { NextRequest, NextResponse } from "next/server";
import { getMdmSession } from "@/lib/auth";
import { parseNewStoreInput } from "@/lib/new-store";
import { createStoreWithAdmin } from "@/lib/store";

/** Super admin adds a store and its admin login. The password is returned once, only in this response. */
export async function POST(req: NextRequest) {
  const session = await getMdmSession(req);
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Super admin kerak" }, { status: 403 });
  }

  const body: unknown = await req.json().catch(() => null);
  const parsed = parseNewStoreInput(body);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    const result = await createStoreWithAdmin(parsed.value);
    if (!result.ok) {
      return NextResponse.json({ error: "Bu email bilan hisob allaqachon bor" }, { status: 409 });
    }
    return NextResponse.json(
      { ok: true, store: result.store, login: { email: result.email, password: parsed.value.password } },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    console.error("[super-admin/stores POST]", err);
    return NextResponse.json({ error: "Server xatosi" }, { status: 500 });
  }
}
