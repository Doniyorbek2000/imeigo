/**
 * Automatic messages, run by the timer in instrumentation.ts: payment reminders to buyers, the day's promises
 * (9:00) and the daily report (20:00) to the store. The IMEI web app delivers them (Telegram bot and app push),
 * so only people with an IMEGO account get one.
 */
import { collectionRows, dailyReport } from "./collections";
import { DAY_MS, tashkentDay, tashkentDayStart, tashkentHour } from "./payment-due";
import { prisma } from "./prisma";
import { toStoredDevice, toStoredSchedule, toStoredStore, updateStore, withDb, writeDemoDb, type StoredDevice, type StoredPaymentSchedule, type StoredStore } from "./store";

const MORNING_HOUR = 9;
const REPORT_HOUR = 20;
const NIGHT_HOUR = 21;
const TIMEOUT_MS = 8000;
const MAX_LISTED = 20;
const STAGES: Record<number, string> = { 3: "D-3", 1: "D-1", 0: "D0", [-1]: "D+1" };

type Recipient = { phone: string } | { webUserId: string } | { chatId: string };

const money = (n: number) => `${new Intl.NumberFormat("ru-RU").format(n)} so'm`;
const dayText = (iso: string) => tashkentDay(Date.parse(iso)).split("-").reverse().join(".");

/** False when the web app did not take the message; the caller then tries again on the next tick. */
export async function deliver(to: Recipient, text: string): Promise<boolean> {
  const secret = process.env.MDM_BOT_SECRET?.trim();
  if (!secret) return false;
  const base = (process.env.WEB_INTERNAL_URL || "http://127.0.0.1:3030").replace(/\/$/, "");
  try {
    const res = await fetch(`${base}/api/internal/mdm-notify`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-bot-secret": secret },
      body: JSON.stringify({ ...to, text }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    if (!res.ok) console.error("[notices] HTTP", res.status);
    return res.ok;
  } catch (err) {
    console.error("[notices]", err instanceof Error ? err.message : err);
    return false;
  }
}

/** Which reminder this due day calls for today, or null. */
export function reminderStage(dueDate: string, now: number): string | null {
  return STAGES[Math.round((tashkentDayStart(Date.parse(dueDate)) - tashkentDayStart(now)) / DAY_MS)] ?? null;
}

function reminderText(stage: string, sum: number, dueDate: string, model: string, store: StoredStore): string {
  const when =
    stage === "D+1" ? `To'lov kuni o'tdi (${dayText(dueDate)}).`
      : stage === "D0" ? "Bugun to'lov kuni."
      : `To'lov kuni yaqin: ${dayText(dueDate)}.`;
  return `${stage === "D+1" ? "⚠️" : "🔔"} ${when}\n${model}: ${money(sum)}\nDo'kon: ${store.name}, ${store.phone}\n\nTo'lash va jadval: IMEGO ilovasida "Mening telefonlarim".`;
}

async function remindBuyers(now: number): Promise<number> {
  const [from, to] = [now - 2 * DAY_MS, now + 4 * DAY_MS];
  const rows = await withDb<{ schedule: StoredPaymentSchedule; device: StoredDevice; store: StoredStore }[]>(
    async () =>
      (
        await prisma.paymentSchedule.findMany({
          where: {
            status: { not: "PAID" },
            dueDate: { gte: new Date(from), lte: new Date(to) },
            device: { status: { not: "PAID_OFF" }, store: { isVerified: true, autoNotices: true } },
          },
          include: { device: { include: { store: true } } },
        })
      ).map((s) => ({ schedule: toStoredSchedule(s), device: toStoredDevice(s.device), store: toStoredStore(s.device.store) })),
    (db) =>
      db.paymentSchedules.flatMap((schedule) => {
        const device = db.devices.find((d) => d.id === schedule.deviceId);
        const store = db.stores.find((s) => s.id === device?.storeId);
        const due = Date.parse(schedule.dueDate);
        const isOpen = schedule.status !== "PAID" && due >= from && due <= to && device?.status !== "PAID_OFF";
        return isOpen && device && store?.isVerified && store.autoNotices !== false ? [{ schedule, device, store }] : [];
      })
  );
  let sent = 0;
  for (const { schedule, device, store } of rows) {
    const stage = reminderStage(schedule.dueDate, now);
    const sum = Math.min(schedule.amount, device.totalDebt - device.paidAmount);
    if (!stage || stage === schedule.remindedStage || sum <= 0) continue;
    if (!(await deliver({ phone: device.customerPhone }, reminderText(stage, sum, schedule.dueDate, device.model, store)))) return sent;
    sent++;
    await withDb<unknown>(
      () => prisma.paymentSchedule.updateMany({ where: { id: schedule.id }, data: { remindedStage: stage } }),
      (db) => {
        db.paymentSchedules = db.paymentSchedules.map((s) => (s.id === schedule.id ? { ...s, remindedStage: stage } : s));
        writeDemoDb(db);
      }
    );
  }
  return sent;
}

function recipientOf(u: { webUserId?: string | null; telegramChatId?: string | null }): Recipient[] {
  return u.webUserId ? [{ webUserId: u.webUserId }] : u.telegramChatId ? [{ chatId: u.telegramChatId }] : [];
}

async function storesWithAdmins(): Promise<{ store: StoredStore; to: Recipient[] }[]> {
  const all = await withDb(
    async () =>
      (await prisma.store.findMany({ where: { isVerified: true, autoNotices: true, devices: { some: {} } }, include: { users: { where: { role: "STORE_ADMIN" } } } })).map((s) => ({
        store: toStoredStore(s), to: s.users.flatMap(recipientOf),
      })),
    (db) =>
      db.stores
        .filter((s) => s.isVerified && s.autoNotices !== false && db.devices.some((d) => d.storeId === s.id))
        .map((store) => ({ store, to: db.users.filter((u) => u.storeId === store.id && u.role === "STORE_ADMIN").flatMap(recipientOf) }))
  );
  return all.filter((s) => s.to.length > 0);
}

async function promisesText(storeId: string, now: number): Promise<string | null> {
  const due = (await collectionRows(storeId, now)).filter(
    (r) => r.promise?.state === "WAITING" && tashkentDay(Date.parse(r.promise.date)) === tashkentDay(now)
  );
  if (due.length === 0) return null;
  const lines = due.slice(0, MAX_LISTED).map((r) => `• ${r.customerName}, ${r.customerPhone}: ${money(r.overdue)}`);
  const more = due.length > MAX_LISTED ? [`va yana ${due.length - MAX_LISTED} ta`] : [];
  return ["🤝 Bugun to'lashga va'da berganlar:", ...lines, ...more].join("\n");
}

async function reportText(store: StoredStore, now: number): Promise<string> {
  const r = await dailyReport(store.id, now);
  return [
    `📊 ${store.name}: kunlik hisobot, ${dayText(new Date(now).toISOString())}`,
    "",
    `🗂 Yangi nasiya: ${r.newSales.count} ta, ${money(r.newSales.sum)}`,
    ...(r.cashSales.count > 0 ? [`🛒 Naqd savdo: ${r.cashSales.count} ta, ${money(r.cashSales.sum)}`] : []),
    `💰 To'lovlar: ${r.payments.count} ta, ${money(r.payments.sum)}`,
    `⚠️ Muddati o'tgan: ${r.overdue.count} ta mijoz, ${money(r.overdue.sum)}`,
    `📅 Ertaga kutilmoqda: ${r.tomorrow.count} ta, ${money(r.tomorrow.sum)}`,
    `🤝 Bugungi va'dalar: ${r.promises.total} ta, bajarildi ${r.promises.kept} ta`,
  ].join("\n");
}

/** A message to the store's owner logins right now (Telegram and app). */
export async function notifyStoreOwners(storeId: string, text: string): Promise<void> {
  const owners = await prisma.user.findMany({ where: { storeId, role: "STORE_ADMIN" } });
  await sendToStore(owners.flatMap(recipientOf), text);
}

async function sendToStore(to: Recipient[], text: string): Promise<boolean> {
  const results = await Promise.all(to.map((r) => deliver(r, text)));
  return results.some(Boolean);
}

let isRunning = false;

/** One tick. Safe to call often: what was sent today is remembered in the DB. */
export async function sendNotices(now = Date.now()): Promise<void> {
  if (isRunning || !process.env.MDM_BOT_SECRET?.trim()) return;
  const hour = tashkentHour(now);
  if (hour < MORNING_HOUR) return;
  isRunning = true;
  try {
    if (hour < NIGHT_HOUR) await remindBuyers(now);
    const today = tashkentDay(now);
    for (const { store, to } of await storesWithAdmins()) {
      if (hour < REPORT_HOUR && store.lastPromiseDay !== today) {
        const text = await promisesText(store.id, now);
        if (text && (await sendToStore(to, text))) await updateStore(store.id, { lastPromiseDay: today });
      }
      if (hour >= REPORT_HOUR && store.lastReportDay !== today && (await sendToStore(to, await reportText(store, now)))) {
        await updateStore(store.id, { lastReportDay: today });
      }
    }
  } finally {
    isRunning = false;
  }
}
