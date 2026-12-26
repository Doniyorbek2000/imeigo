export const DAY_MS = 24 * 60 * 60 * 1000;
const TASHKENT_OFFSET_MS = 5 * 60 * 60 * 1000; // UTC+5, no DST

/** Start of the Tashkent calendar day that contains `ms`. */
export function tashkentDayStart(ms: number): number {
  return Math.floor((ms + TASHKENT_OFFSET_MS) / DAY_MS) * DAY_MS - TASHKENT_OFFSET_MS;
}

/**
 * Nothing writes OVERDUE on its own, so lateness is derived: an unpaid entry is overdue once its
 * due day has ended in Tashkent. Shared by the dashboard and the Telegram debtors list.
 */
export function effectivePaymentStatus(s: { status: string; dueDate: string }, now = Date.now()): string {
  if (s.status !== "PENDING") return s.status;
  return Date.parse(s.dueDate) < tashkentDayStart(now) ? "OVERDUE" : "PENDING";
}

/** "2027-01-05" of the Tashkent calendar day. */
export function tashkentDay(ms: number): string {
  return new Date(ms + TASHKENT_OFFSET_MS).toISOString().slice(0, 10);
}

export function tashkentHour(ms: number): number {
  return new Date(ms + TASHKENT_OFFSET_MS).getUTCHours();
}

/** Noon in Tashkent of "YYYY-MM-DD" (the same calendar day in nearby time zones), or null for a day that does not exist. */
export function parseDay(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T07:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value) ? date : null;
}
