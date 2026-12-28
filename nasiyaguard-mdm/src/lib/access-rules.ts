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

/** A web store account's login is "shop:998…": people see the phone number instead. */
export const loginLabel = (login: string): string => login.replace(/^shop:(?=998\d{9}$)/, "+");

export const can = (role: string, permission: Permission): boolean => PERMISSIONS[role as UserRole]?.includes(permission) ?? false;
