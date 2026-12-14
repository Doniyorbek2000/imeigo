import { NextRequest, NextResponse } from "next/server";
import { ADMIN_USERS_EXPORT_LIMIT, listAdminUsers, usersCsv, type AdminUserRow } from "@/lib/admin-users";
import { requireAdmin } from "../../require-admin";

const ROLES: AdminUserRow["role"][] = ["USER", "PARTNER", "ADMIN"];

/** ?q=&role= (same filters as the list) → every matching user as a CSV download. */
export async function GET(request: NextRequest) {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;
  const params = request.nextUrl.searchParams;
  const role = ROLES.find((r) => r === params.get("role"));
  const users = await listAdminUsers({ q: params.get("q") ?? "", role, limit: ADMIN_USERS_EXPORT_LIMIT });
  const day = new Date().toISOString().slice(0, 10);
  return new NextResponse(usersCsv(users), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="imego-foydalanuvchilar-${day}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
