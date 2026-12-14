import { NextRequest, NextResponse } from "next/server";
import { getAdminCounts, listAdminUsers, type AdminUserRow } from "@/lib/admin-users";
import { requireAdmin } from "../require-admin";

const ROLES: AdminUserRow["role"][] = ["USER", "PARTNER", "ADMIN"];

/** ?q=<search>&role=USER|PARTNER|ADMIN → counts plus the newest matching users with their saved phones. */
export async function GET(request: NextRequest) {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;
  const params = request.nextUrl.searchParams;
  const roleParam = params.get("role");
  const role = ROLES.find((r) => r === roleParam);
  const [counts, users] = await Promise.all([getAdminCounts(), listAdminUsers({ q: params.get("q") ?? "", role })]);
  return NextResponse.json({ counts, users });
}
