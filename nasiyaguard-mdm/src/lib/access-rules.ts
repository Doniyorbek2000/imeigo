/** Role rights, free of server imports so the panel can hide what the API would refuse. */
import type { UserRole } from "./store";

/** VIEW: devices and schedules. SELL: sales and the till. COLLECT: late payers and phone commands. PAY: take a payment. OWNER: the rest. */
export type Permission = "VIEW" | "SELL" | "COLLECT" | "PAY" | "OWNER";

const PERMISSIONS: Record<UserRole, Permission[]> = {
  STORE_ADMIN: ["VIEW", "SELL", "COLLECT", "PAY", "OWNER"],
  STORE_SELLER: ["VIEW", "SELL", "PAY"],
  STORE_COLLECTOR: ["VIEW", "COLLECT", "PAY"],
  SUPER_ADMIN: [],
};

export const can = (role: string, permission: Permission): boolean => PERMISSIONS[role as UserRole]?.includes(permission) ?? false;
