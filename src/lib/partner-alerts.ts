import { isLinkTokenFresh, newLinkToken } from "./link-token";
import { Api } from "grammy";
import { prisma } from "./prisma";
import { withDb, type StoredImeiRecord } from "./store";

/** Statuses where a check means someone may be trying to resell a phone the store still owns a claim on. */
const ACTIVE_STATUSES = ["INSTALLMENT", "MDM_LOCKED", "STOLEN", "LOST"];
const ALERT_LIST_SIZE = 20;
const ALERT_THROTTLE_MS = 10 * 60 * 1000;

export interface StoreAlert {
  id: string;
  imei: string;
  model: string | null;
  contractNumber: string | null;
  channel: string;
  checkedAt: string;
}

/** Recent buyer checks that hit this store's active (unpaid / locked) records. */
export async function getStoreAlerts(partnerStoreId: string) {
  return withDb<StoreAlert[]>(
    async () => {
      const logs = await prisma.checkLog.findMany({
        where: { imeiRecord: { partnerStoreId }, resultStatus: { in: ACTIVE_STATUSES } },
        include: { imeiRecord: { select: { model: true, contractNumber: true } } },
        orderBy: { createdAt: "desc" },
        take: ALERT_LIST_SIZE,
      });
      return logs.map((l) => ({
        id: l.id,
        imei: l.imei,
        model: l.imeiRecord?.model ?? null,
        contractNumber: l.imeiRecord?.contractNumber ?? null,
        channel: l.channel,
        checkedAt: l.createdAt.toISOString(),
      }));
    },
    (db) => {
      const records = new Map(
        db.imeiRecords.filter((r) => r.partnerStoreId === partnerStoreId).map((r) => [r.id, r])
      );
      const result = db.checkLogs
        .filter((l) => l.imeiRecordId && records.has(l.imeiRecordId) && ACTIVE_STATUSES.includes(l.resultStatus))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, ALERT_LIST_SIZE)
        .map((l) => {
          const r = records.get(l.imeiRecordId as string);
          return {
            id: l.id,
            imei: l.imei,
            model: r?.model ?? null,
            contractNumber: r?.contractNumber ?? null,
            channel: l.channel,
            checkedAt: l.createdAt,
          };
        });
      return { result };
    }
  );
}

/** Store deletes its own record (e.g. typed a wrong IMEI). Returns false if it is not theirs. */
export async function deleteOwnRecord(recordId: string, partnerStoreId: string) {
  return withDb(
    async () => {
      const { count } = await prisma.imeiRecord.deleteMany({ where: { id: recordId, partnerStoreId } });
      return count > 0;
    },
    (db) => {
      const before = db.imeiRecords.length;
      db.imeiRecords = db.imeiRecords.filter((r) => !(r.id === recordId && r.partnerStoreId === partnerStoreId));
      const deleted = db.imeiRecords.length < before;
      return { result: deleted, dirty: deleted };
    }
  );
}

// ─── Telegram ────────────────────────────────────────────────────────────────

export function botApi(): Api | null {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  return token ? new Api(token) : null;
}

/** Creates a one-time t.me deep link that binds the store owner's Telegram chat. Null when the bot is off. */
export async function createTelegramLink(partnerStoreId: string): Promise<string | null> {
  const api = botApi();
  if (!api) return null;
  const token = newLinkToken();
  await withDb(
    async () => {
      await prisma.partnerStore.update({ where: { id: partnerStoreId }, data: { telegramLinkToken: token } });
      return true;
    },
    (db) => {
      const store = db.partnerStores.find((s) => s.id === partnerStoreId);
      if (store) store.telegramLinkToken = token;
      return { result: true, dirty: true };
    }
  );
  const me = await api.getMe();
  return `https://t.me/${me.username}?start=link_${token}`;
}

/** Bot side of the deep link: stores the chat id and burns the token. Returns the store name or null. */
export async function linkTelegramChat(token: string, chatId: string) {
  if (!isLinkTokenFresh(token)) return null;
  const { data } = await withDb<string | null>(
    async () => {
      const store = await prisma.partnerStore.findFirst({ where: { telegramLinkToken: token } });
      if (!store) return null;
      const claimed = await prisma.partnerStore.updateMany({
        where: { id: store.id, telegramLinkToken: token },
        data: { telegramChatId: chatId, telegramLinkToken: null },
      });
      return claimed.count === 1 ? store.storeName : null;
    },
    (db) => {
      const store = db.partnerStores.find((s) => s.telegramLinkToken === token);
      if (!store) return { result: null };
      store.telegramChatId = chatId;
      store.telegramLinkToken = null;
      return { result: store.storeName, dirty: true };
    }
  );
  return data;
}

// shortcut: in-memory throttle, fine for the single pm2 instance; move to the DB if the app is scaled out.
const lastAlertAt = new Map<string, number>();

/** Tells the owning store on Telegram that a buyer just checked one of its active records. Never throws. */
export async function notifyStoreOfCheck(record: StoredImeiRecord): Promise<void> {
  try {
    const api = botApi();
    if (!api || !record.partnerStoreId) return;
    const now = Date.now();
    if (now - (lastAlertAt.get(record.id) ?? 0) < ALERT_THROTTLE_MS) return;
    lastAlertAt.set(record.id, now);

    const { data: chatId } = await withDb<string | null>(
      async () =>
        (await prisma.partnerStore.findUnique({ where: { id: record.partnerStoreId as string } }))
          ?.telegramChatId ?? null,
      (db) => ({
        result: db.partnerStores.find((s) => s.id === record.partnerStoreId)?.telegramChatId ?? null,
      })
    );
    if (!chatId) return;

    const lines = [
      "⚠️ Nasiyadagi telefoningiz hozir tekshirildi",
      `📱 ${[record.brand, record.model].filter(Boolean).join(" ") || "Telefon"}`,
      `IMEI: ${record.imei}`,
      record.contractNumber ? `📄 Shartnoma: ${record.contractNumber}` : null,
      `🕒 ${new Date(now).toLocaleString("uz-UZ", { timeZone: "Asia/Tashkent" })}`,
      "",
      "Kimdir bu telefonni sotib olmoqchi yoki sotmoqchi bo'lishi mumkin. Mijoz bilan bog'laning.",
    ].filter((l): l is string => l !== null);
    await api.sendMessage(chatId, lines.join("\n"));
  } catch (err) {
    console.error("[partner-alerts] notify failed", err);
  }
}
