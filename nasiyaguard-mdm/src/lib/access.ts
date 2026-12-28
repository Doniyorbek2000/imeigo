/** Who may do what in a store panel. Staff are checked in the DB on every call, so a dismissed one is out at once. */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { can, loginLabel, type Permission } from "./access-rules";
import { getMdmSession, type MdmSession } from "./auth";
import { prisma } from "./prisma";
import { withDb, type StoredUser, type UserRole } from "./store";

export interface StoreAccess {
  userId: string;
  email: string;
  role: UserRole;
  storeId: string;
  /** Shown on sales and till entries. */
  author: string;
  /** Where the person works; null = the main shop. */
  branchId: string | null;
}

/** The session's rights as they are now, or null when it has no store or its login was switched off. */
export async function storeAccess(session: MdmSession | null): Promise<StoreAccess | null> {
  if (!session?.storeId || session.role === "SUPER_ADMIN") return null;
  const user = await withDb<Pick<StoredUser, "role" | "storeId" | "name" | "branchId" | "disabledAt"> | null>(
    async () => {
      const u = await prisma.user.findUnique({ where: { id: session.userId } });
      return u && { ...u, disabledAt: u.disabledAt?.toISOString() ?? null };
    },
    (db) => db.users.find((u) => u.id === session.userId) ?? null
  );
  if (!user || user.disabledAt || user.storeId !== session.storeId) return null;
  return {
    userId: session.userId, email: session.email, role: user.role, storeId: session.storeId,
    author: user.name ?? loginLabel(session.email), branchId: user.branchId ?? null,
  };
}

/** For store API routes: the caller's rights, or the 401/403 to return. */
export async function requireStore(req: NextRequest, permission: Permission): Promise<StoreAccess | NextResponse> {
  const access = await storeAccess(await getMdmSession(req));
  if (!access) return NextResponse.json({ error: "Avtorizatsiya talab qilinadi" }, { status: 401 });
  if (!can(access.role, permission)) return NextResponse.json({ error: "Sizda bu amal uchun ruxsat yo'q" }, { status: 403 });
  return access;
}
