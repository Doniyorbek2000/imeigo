export const DAY_MS = 24 * 60 * 60 * 1000;
const TASHKENT_OFFSET_MS = 5 * 60 * 60 * 1000; // UTC+5, no DST

/** Start of the current day in Tashkent, as a UTC instant (the server clock may run in UTC). */
export function tashkentDayStart(now: number): number {
  return Math.floor((now + TASHKENT_OFFSET_MS) / DAY_MS) * DAY_MS - TASHKENT_OFFSET_MS;
}
