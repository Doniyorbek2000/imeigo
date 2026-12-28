/**
 * Automatic locking of overdue phones. Off until the store turns it on (Store.autoLockDays).
 * The phone gets the same moment as `lockAt`, so it also locks when it is kept offline.
 */
import { prisma } from "./prisma";
import { pushCommand } from "./push";
import { DAY_MS, tashkentDayStart } from "./payment-due";
import {
  canCommand, getStoreById, issueCommand, toStoredCommand, toStoredDevice, toStoredSchedule, withDb,
  type StoredCommandLog, type StoredDevice, type StoredPaymentSchedule,
} from "./store";

export const MAX_AUTO_LOCK_DAYS = 30;
export const AUTO_LOCK_ISSUER = "avtomatik";
const AUTO_LOCK_MESSAGE = "To'lov muddati o'tdi. To'lovni qiling yoki do'kon bilan bog'laning, telefon shundan keyin ochiladi.";

/**
 * When an unpaid phone locks: `days` full days after the due day ended. If the store unlocked it by
 * hand with the debt still open, the customer gets the same number of days again.
 */
export function autoLockAt(input: { oldestDue: string | null; lastUnlockAt: string | null; days: number | null }): number | null {
  if (input.days === null || !input.oldestDue) return null;
  const byDebt = tashkentDayStart(Date.parse(input.oldestDue)) + (input.days + 1) * DAY_MS;
  const byUnlock = input.lastUnlockAt ? Date.parse(input.lastUnlockAt) + input.days * DAY_MS : 0;
  return Math.max(byDebt, byUnlock);
}

export interface PhoneTerms {
  /** ISO time after which the phone locks itself, or null. */
  lockAt: string | null;
  nextPayment: { dueDate: string; amount: number } | null;
}

/** What the agent on the phone needs to know about the debt. */
export async function phoneTerms(device: StoredDevice): Promise<PhoneTerms> {
  const remaining = device.totalDebt - device.paidAmount;
  if (device.status === "PAID_OFF" || remaining <= 0) return { lockAt: null, nextPayment: null };
  const [store, due, unlock] = await Promise.all([
    getStoreById(device.storeId),
    withDb<StoredPaymentSchedule | null>(
      async () => {
        const row = await prisma.paymentSchedule.findFirst({
          where: { deviceId: device.id, status: { not: "PAID" } },
          orderBy: { dueDate: "asc" },
        });
        return row && toStoredSchedule(row);
      },
      (db) =>
        db.paymentSchedules
          .filter((s) => s.deviceId === device.id && s.status !== "PAID")
          .sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0] ?? null
    ),
    withDb<StoredCommandLog | null>(
      async () => {
        const row = await prisma.commandLog.findFirst({
          where: { deviceId: device.id, command: "UNLOCK" },
          orderBy: { createdAt: "desc" },
        });
        return row && toStoredCommand(row);
      },
      (db) =>
        db.commandLogs
          .filter((c) => c.deviceId === device.id && c.command === "UNLOCK")
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null
    ),
  ]);
  // A store whose verification was withdrawn may not lock phones, by hand or automatically; an iPhone cannot be locked at all.
  const days = store?.isVerified && canCommand(device.platform, "LOCK") ? (store.autoLockDays ?? null) : null;
  const lockAt = autoLockAt({ oldestDue: due?.dueDate ?? null, lastUnlockAt: unlock?.createdAt ?? null, days });
  return {
    lockAt: lockAt === null ? null : new Date(lockAt).toISOString(),
    nextPayment: due && { dueDate: due.dueDate, amount: Math.min(due.amount, remaining) },
  };
}

/** Timer job (instrumentation.ts): locks every phone whose time has come. Returns how many. */
export async function lockOverduePhones(now = Date.now()): Promise<number> {
  const candidates = await withDb<StoredDevice[]>(
    async () =>
      (
        await prisma.device.findMany({
          where: {
            status: { in: ["ACTIVE", "WARNING"] },
            store: { isVerified: true, autoLockDays: { not: null } },
            paymentSchedules: { some: { status: { not: "PAID" }, dueDate: { lt: new Date(now) } } },
          },
        })
      ).map(toStoredDevice),
    (db) => db.devices.filter((d) => d.status === "ACTIVE" || d.status === "WARNING")
  );
  let locked = 0;
  for (const device of candidates) {
    const { lockAt } = await phoneTerms(device);
    if (lockAt === null || Date.parse(lockAt) > now) continue;
    const log = await issueCommand({ deviceId: device.id, command: "LOCK", issuedBy: AUTO_LOCK_ISSUER, lockMessage: AUTO_LOCK_MESSAGE });
    if (!log) continue;
    locked++;
    void pushCommand(device, "LOCK", log.id, AUTO_LOCK_MESSAGE).catch((err) => console.error("[auto-lock] Push failed:", err));
  }
  return locked;
}
