import { NextRequest, NextResponse } from "next/server";
import { requireStore } from "@/lib/access";
import { normalizeUzPhone } from "@/lib/new-store";
import { isOwnBranch, ShopError } from "@/lib/shop";
import { addStaff, listStaff, resetStaffPassword, setStaffDisabled, STAFF_ROLES } from "@/lib/staff";
import type { UserRole } from "@/lib/store";

const MAX_NAME = 80;
const str = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");

export async function GET(req: NextRequest) {
  const access = await requireStore(req, "OWNER");
  if (access instanceof NextResponse) return access;
  return NextResponse.json({ staff: await listStaff(access.storeId) });
}

/** POST { action: "add", name, phone, role, branchId? } | { action: "password" | "disable" | "enable", id }. A new password is in the answer, once. */
export async function POST(req: NextRequest) {
  const access = await requireStore(req, "OWNER");
  if (access instanceof NextResponse) return access;
  const { storeId } = access;
  const body = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const id = str(body.id);
  try {
    if (body.action === "disable" || body.action === "enable") {
      await setStaffDisabled(storeId, id, body.action === "disable");
      return NextResponse.json({ ok: true });
    }
    let password: string;
    if (body.action === "password") {
      password = await resetStaffPassword(storeId, id);
    } else if (body.action === "add") {
      const name = str(body.name);
      const phone = normalizeUzPhone(str(body.phone));
      const role = body.role as UserRole;
      const branchId = str(body.branchId) || null;
      if (name.length < 2 || name.length > MAX_NAME) throw new ShopError("Xodim ismini kiriting");
      if (!phone) throw new ShopError("Telefon raqam noto'g'ri (+998 XX XXX XX XX)");
      if (!STAFF_ROLES.includes(role)) throw new ShopError("Lavozimni tanlang");
      if (!(await isOwnBranch(storeId, branchId))) throw new ShopError("Filial topilmadi");
      password = await addStaff(storeId, { name, phone, role, branchId });
    } else {
      return NextResponse.json({ error: "action" }, { status: 400 });
    }
    return NextResponse.json({ ok: true, password }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    if (err instanceof ShopError) return NextResponse.json({ error: err.message }, { status: 409 });
    console.error("[shop/staff]", err);
    return NextResponse.json({ error: "Server xatosi" }, { status: 500 });
  }
}
