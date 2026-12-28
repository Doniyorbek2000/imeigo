import { effectivePaymentStatus } from "./payment-due";
import { isLinkTokenFresh, newLinkToken } from "./link-token";
import { prisma } from "./prisma";
import { bookCounterPayment } from "./shop";
import {
  getAdminOverview,
  getStoreById,
  getStoreDevices,
  setScheduleStatusManually,
  withDb,
  writeDemoDb,
  type StoredStore,
  type StoredUser,
  type UserRole,
} from "./store";

/** What a Telegram chat may do in the MDM: the linked panel user and their store. */
export interface BotIdentity {
  userId: string;
  email: string;
  role: UserRole;
  storeId: string | null;
  storeName: string | null;
  isVerified: boolean;
}

export const OPEN_DEBT_LIMIT = 15;

function toIdentity(user: Pick<StoredUser, "id" | "email" | "role" | "storeId">, store: StoredStore | null): BotIdentity {
  return {
    userId: user.id,
    email: user.email,
    role: user.role,
    storeId: user.storeId,
    storeName: store?.name ?? null,
    isVerified: store?.isVerified ?? user.role === "SUPER_ADMIN",
  };
}

/** One-time token for t.me/<bot>?start=m_<token>; expires after LINK_TOKEN_TTL_MS. */
export async function createMdmLinkToken(userId: string): Promise<string> {
  const token = newLinkToken();
  await withDb(
    async () => {
      await prisma.user.update({ where: { id: userId }, data: { telegramLinkToken: token } });
    },
    (db) => {
      const user = db.users.find((u) => u.id === userId);
      if (user) user.telegramLinkToken = token;
      writeDemoDb(db);
    },
  );
  return token;
}

/** Binds the chat to the token's user, burns the token and frees the chat from other panel users. */
export async function linkMdmChat(token: string, chatId: string): Promise<BotIdentity | null> {
  if (!isLinkTokenFresh(token)) return null;
  const user = await withDb(
    async () => {
      const found = await prisma.user.findFirst({ where: { telegramLinkToken: token } });
      if (!found) return null;
      // Burn first and go on only if this call burned it: two concurrent /start taps can't both link.
      const burned = await prisma.user.updateMany({ where: { id: found.id, telegramLinkToken: token }, data: { telegramLinkToken: null } });
      if (burned.count !== 1) return null;
      await prisma.$transaction([
        prisma.user.updateMany({ where: { telegramChatId: chatId, NOT: { id: found.id } }, data: { telegramChatId: null } }),
        prisma.user.update({ where: { id: found.id }, data: { telegramChatId: chatId } }),
      ]);
      return { id: found.id, email: found.email, role: found.role as UserRole, storeId: found.storeId };
    },
    (db) => {
      const found = db.users.find((u) => u.telegramLinkToken === token);
      if (!found) return null;
      db.users.forEach((u) => {
        if (u.telegramChatId === chatId) u.telegramChatId = null;
      });
      found.telegramChatId = chatId;
      found.telegramLinkToken = null;
      writeDemoDb(db);
      return found;
    },
  );
  if (!user) return null;
  return toIdentity(user, user.storeId ? await getStoreById(user.storeId) : null);
}

export async function findMdmIdentity(chatId: string): Promise<BotIdentity | null> {
  return findIdentity({ telegramChatId: chatId });
}

/** The MDM login that one store account (IMEI web User.id) signed into via /api/auth/sso. */
export async function findMdmIdentityByWebUser(webUserId: string): Promise<BotIdentity | null> {
  return findIdentity({ webUserId });
}

async function findIdentity(where: { telegramChatId: string } | { webUserId: string }): Promise<BotIdentity | null> {
  const [key, value] = Object.entries(where)[0] as ["telegramChatId" | "webUserId", string];
  const user = await withDb(
    async () => {
      const found = await prisma.user.findFirst({ where: { [key]: value } });
      return found ? { id: found.id, email: found.email, role: found.role as UserRole, storeId: found.storeId } : null;
    },
    (db) => db.users.find((u) => u[key] === value) ?? null,
  );
  if (!user) return null;
  return toIdentity(user, user.storeId ? await getStoreById(user.storeId) : null);
}

export async function unlinkMdmChat(chatId: string): Promise<void> {
  await withDb(
    async () => {
      await prisma.user.updateMany({ where: { telegramChatId: chatId }, data: { telegramChatId: null } });
    },
    (db) => {
      db.users.forEach((u) => {
        if (u.telegramChatId === chatId) u.telegramChatId = null;
      });
      writeDemoDb(db);
    },
  );
}

/** Customers behind on payments (or already warned/locked), biggest overdue sum first. */
export async function listDebtors(storeId: string, now = Date.now()) {
  const { devices, schedules } = await getStoreDevices(storeId);
  const isOverdue = (s: (typeof schedules)[number]) => effectivePaymentStatus(s, now) === "OVERDUE";
  return devices
    .filter((d) => d.status !== "PAID_OFF")
    .map((d) => {
      const late = schedules.filter((s) => s.deviceId === d.id && isOverdue(s));
      return {
        id: d.id,
        model: d.model,
        customerName: d.customerName,
        customerPhone: d.customerPhone,
        imei: d.imei,
        platform: d.platform,
        status: d.status,
        debt: Math.max(0, d.totalDebt - d.paidAmount),
        overdue: late.reduce((sum, s) => sum + s.amount, 0),
        overdueCount: late.length,
      };
    })
    .filter((d) => d.overdueCount > 0 || d.status === "WARNING" || d.status === "LOCKED")
    .sort((a, b) => b.overdue - a.overdue)
    .slice(0, OPEN_DEBT_LIMIT);
}

export async function storeStats(storeId: string) {
  const { devices } = await getStoreDevices(storeId);
  const count = (status: string) => devices.filter((d) => d.status === status).length;
  return {
    devices: devices.length,
    active: count("ACTIVE"),
    warning: count("WARNING"),
    locked: count("LOCKED"),
    outstanding: devices.reduce((sum, d) => sum + Math.max(0, d.totalDebt - d.paidAmount), 0),
  };
}

export async function superAdminStats() {
  const o = await getAdminOverview();
  return {
    totalStores: o.totalStores,
    verifiedStores: o.verifiedStores,
    totalDevices: o.totalDevices,
    lockedDevices: o.lockedDevices,
    pendingStores: o.stores
      .filter((s) => !s.isVerified)
      .slice(0, 10)
      .map((s) => ({ id: s.id, name: s.name, ownerName: s.ownerName, phone: s.phone, city: s.city })),
  };
}

/** Cash taken at the counter: marks the earliest unpaid schedule entry of the store's own device as PAID. */
export async function payNextDue(storeId: string, deviceId: string): Promise<{ ok: true; amount: number } | { ok: false; error: string }> {
  const { devices, schedules } = await getStoreDevices(storeId);
  if (!devices.some((d) => d.id === deviceId)) return { ok: false, error: "NOT_FOUND" };
  const next = schedules
    .filter((s) => s.deviceId === deviceId && s.status !== "PAID")
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
  if (!next) return { ok: false, error: "NOTHING_DUE" };
  const result = await setScheduleStatusManually({ deviceId, scheduleId: next.id, status: "PAID" });
  if (result.outcome !== "UPDATED") return { ok: false, error: result.outcome };
  await bookCounterPayment({ storeId, branchId: null }, result.paidDelta, `${result.device.customerName}, ${result.device.model}`, "Telegram bot").catch((err) =>
    console.error("[bot] till", err)
  );
  return { ok: true, amount: next.amount };
}
