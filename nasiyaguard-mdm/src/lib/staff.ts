import bcrypt from "bcryptjs";
import { generateStorePassword } from "./new-store";
import { prisma } from "./prisma";
import { ShopError } from "./shop";
import type { UserRole } from "./store";

export const STAFF_ROLES: UserRole[] = ["STORE_SELLER", "STORE_COLLECTOR"];
const HASH_ROUNDS = 10;

export interface StaffRow {
  id: string;
  name: string;
  phone: string;
  role: UserRole;
  branchId: string | null;
  isDisabled: boolean;
}

export async function listStaff(storeId: string): Promise<StaffRow[]> {
  const rows = await prisma.user.findMany({ where: { storeId, role: { in: STAFF_ROLES } }, orderBy: { createdAt: "asc" } });
  return rows.map((u) => ({ id: u.id, name: u.name ?? "", phone: u.email, role: u.role, branchId: u.branchId, isDisabled: u.disabledAt !== null }));
}

/** Creates the login and returns its password, which is shown once and stored only as a hash. */
export async function addStaff(storeId: string, staff: { name: string; phone: string; role: UserRole; branchId: string | null }): Promise<string> {
  const password = generateStorePassword();
  const { phone, ...rest } = staff;
  try {
    await prisma.user.create({ data: { ...rest, email: phone, storeId, passwordHash: await bcrypt.hash(password, HASH_ROUNDS) } });
  } catch (err) {
    if ((err as { code?: string } | null)?.code === "P2002") throw new ShopError("Bu raqam bilan xodim allaqachon bor");
    throw err;
  }
  return password;
}

const ownStaff = (storeId: string, id: string) => ({ id, storeId, role: { in: STAFF_ROLES } });

export async function setStaffDisabled(storeId: string, id: string, isDisabled: boolean): Promise<void> {
  const { count } = await prisma.user.updateMany({ where: ownStaff(storeId, id), data: { disabledAt: isDisabled ? new Date() : null } });
  if (count === 0) throw new ShopError("Xodim topilmadi");
}

export async function resetStaffPassword(storeId: string, id: string): Promise<string> {
  const password = generateStorePassword();
  const { count } = await prisma.user.updateMany({ where: ownStaff(storeId, id), data: { passwordHash: await bcrypt.hash(password, HASH_ROUNDS) } });
  if (count === 0) throw new ShopError("Xodim topilmadi");
  return password;
}
