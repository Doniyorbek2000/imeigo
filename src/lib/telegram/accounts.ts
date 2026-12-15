import { isLinkTokenFresh, newLinkToken } from "../link-token";
import { prisma } from "../prisma";
import { withDb } from "../store";

export type BotRole = "USER" | "PARTNER" | "ADMIN";

/** The web account a Telegram chat acts as. */
export interface TelegramIdentity {
  userId: string;
  name: string;
  role: BotRole;
  partnerStoreId: string | null;
}

export const USER_LINK_PREFIX = "u_";

/**
 * Chats that are admins without a linked web account (TELEGRAM_ADMIN_CHAT_IDS, comma-separated).
 * Only honoured when the webhook secret is set: without it anyone could post a fake update from that chat id.
 */
export function envAdminChatIds(): string[] {
  if (!process.env.TELEGRAM_WEBHOOK_SECRET?.trim()) return [];
  return (process.env.TELEGRAM_ADMIN_CHAT_IDS ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter((id) => /^-?\d{1,20}$/.test(id));
}

/** One-time token for t.me/<bot>?start=u_<token>; 128-bit random, expires after LINK_TOKEN_TTL_MS. */
export async function createUserLinkToken(userId: string): Promise<string> {
  const token = newLinkToken();
  await withDb(
    async () => {
      await prisma.user.update({ where: { id: userId }, data: { telegramLinkToken: token } });
      return true;
    },
    (db) => {
      const user = db.users.find((u) => u.id === userId);
      if (user) user.telegramLinkToken = token;
      return { result: true, dirty: true };
    },
  );
  return token;
}

/** Binds the chat to the token's user, burns the token and frees the chat from any other account. */
export async function linkUserChat(token: string, chatId: string): Promise<TelegramIdentity | null> {
  if (!isLinkTokenFresh(token)) return null;
  const { data } = await withDb<TelegramIdentity | null>(
    async () => {
      const user = await prisma.user.findFirst({ where: { telegramLinkToken: token }, include: { partnerStore: true } });
      if (!user) return null;
      // Burn first and go on only if this call burned it: two concurrent /start taps can't both link.
      const burned = await prisma.user.updateMany({ where: { id: user.id, telegramLinkToken: token }, data: { telegramLinkToken: null } });
      if (burned.count !== 1) return null;
      await prisma.$transaction([
        prisma.user.updateMany({ where: { telegramChatId: chatId, NOT: { id: user.id } }, data: { telegramChatId: null } }),
        prisma.user.update({ where: { id: user.id }, data: { telegramChatId: chatId } }),
      ]);
      return { userId: user.id, name: user.name, role: user.role, partnerStoreId: user.partnerStore?.id ?? null };
    },
    (db) => {
      const user = db.users.find((u) => u.telegramLinkToken === token);
      if (!user) return { result: null };
      db.users.forEach((u) => {
        if (u.telegramChatId === chatId) u.telegramChatId = null;
      });
      user.telegramChatId = chatId;
      user.telegramLinkToken = null;
      const store = db.partnerStores.find((s) => s.userId === user.id);
      return { result: { userId: user.id, name: user.name, role: user.role, partnerStoreId: store?.id ?? null }, dirty: true };
    },
  );
  return data;
}

/**
 * The account behind a chat: a linked user first, else a partner store whose alert chat this is
 * (stores linked before account linking existed keep working).
 */
export async function findChatIdentity(chatId: string): Promise<TelegramIdentity | null> {
  const linked = await findLinkedIdentity(chatId);
  if (!envAdminChatIds().includes(chatId)) return linked;
  // A configured admin chat acts as admin even if it is linked to a store or owner account.
  return { userId: linked?.userId ?? "", name: linked?.name ?? "Admin", role: "ADMIN", partnerStoreId: null };
}

async function findLinkedIdentity(chatId: string): Promise<TelegramIdentity | null> {
  const { data } = await withDb<TelegramIdentity | null>(
    async () => {
      const user =
        (await prisma.user.findFirst({ where: { telegramChatId: chatId }, include: { partnerStore: true } })) ??
        (await prisma.partnerStore.findFirst({ where: { telegramChatId: chatId }, include: { user: { include: { partnerStore: true } } } }))?.user;
      return user ? { userId: user.id, name: user.name, role: user.role, partnerStoreId: user.partnerStore?.id ?? null } : null;
    },
    (db) => {
      const user =
        db.users.find((u) => u.telegramChatId === chatId) ??
        db.users.find((u) => u.id === db.partnerStores.find((s) => s.telegramChatId === chatId)?.userId);
      if (!user) return { result: null };
      const store = db.partnerStores.find((s) => s.userId === user.id);
      return { result: { userId: user.id, name: user.name, role: user.role, partnerStoreId: store?.id ?? null } };
    },
  );
  return data;
}

/** Disconnects the chat from every web account (user link and partner alerts). */
export async function unlinkChat(chatId: string): Promise<void> {
  await withDb(
    async () => {
      await prisma.$transaction([
        prisma.user.updateMany({ where: { telegramChatId: chatId }, data: { telegramChatId: null } }),
        prisma.partnerStore.updateMany({ where: { telegramChatId: chatId }, data: { telegramChatId: null } }),
      ]);
      return true;
    },
    (db) => {
      db.users.forEach((u) => {
        if (u.telegramChatId === chatId) u.telegramChatId = null;
      });
      db.partnerStores.forEach((s) => {
        if (s.telegramChatId === chatId) s.telegramChatId = null;
      });
      return { result: true, dirty: true };
    },
  );
}

/** Chats to notify for one user: their own link, plus their store's alert chat for partners. */
export async function chatIdsForUser(userId: string): Promise<string[]> {
  const { data } = await withDb<string[]>(
    async () => {
      const user = await prisma.user.findUnique({ where: { id: userId }, include: { partnerStore: true } });
      return [user?.telegramChatId, user?.partnerStore?.telegramChatId].filter((c): c is string => Boolean(c));
    },
    (db) => {
      const user = db.users.find((u) => u.id === userId);
      const store = db.partnerStores.find((s) => s.userId === userId);
      return { result: [user?.telegramChatId, store?.telegramChatId].filter((c): c is string => Boolean(c)) };
    },
  );
  return [...new Set(data)];
}

export async function adminChatIds(): Promise<string[]> {
  const { data } = await withDb<string[]>(
    async () =>
      (await prisma.user.findMany({ where: { role: "ADMIN", telegramChatId: { not: null } }, select: { telegramChatId: true } })).map(
        (u) => u.telegramChatId as string,
      ),
    (db) => ({ result: db.users.filter((u) => u.role === "ADMIN" && u.telegramChatId).map((u) => u.telegramChatId as string) }),
  );
  return [...new Set([...data, ...envAdminChatIds()])];
}
