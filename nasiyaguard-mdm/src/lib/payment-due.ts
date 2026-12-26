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
