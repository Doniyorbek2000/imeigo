/** Installment plan of a sale: equal monthly sums, the last one takes the rounding. */
export const MAX_MONTHS = 36;
/** PQ-294, from 1 January 2027: installment sales by registered operators. Shown as a warning, not enforced. */
export const LEGAL_MAX_MONTHS = 12;
export const LEGAL_MAX_PRICE = 110_000_000;
const ROUND_TO = 1000;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export interface PlanEntry {
  dueDate: string;
  amount: number;
}

/** `firstDue` is "YYYY-MM-DD" in Tashkent. Null when the input makes no plan. */
export function buildPlan(total: number, months: number, firstDue: string): PlanEntry[] | null {
  const m = DATE_RE.exec(firstDue);
  if (!m || !Number.isInteger(months) || months < 1 || months > MAX_MONTHS) return null;
  const [year, month, day] = [Number(m[1]), Number(m[2]) - 1, Number(m[3])];
  if (new Date(Date.UTC(year, month, day)).getUTCDate() !== day || month > 11) return null;

  const rounded = Math.floor(total / months / ROUND_TO) * ROUND_TO;
  const monthly = rounded > 0 ? rounded : Math.floor(total / months);
  if (monthly < 1) return null;
  return Array.from({ length: months }, (_, i) => {
    // The 31st falls on the last day of a shorter month.
    const lastDay = new Date(Date.UTC(year, month + i + 1, 0)).getUTCDate();
    return {
      // Noon in Tashkent: the same calendar day in every nearby time zone.
      dueDate: new Date(Date.UTC(year, month + i, Math.min(day, lastDay), 7)).toISOString(),
      amount: i === months - 1 ? total - monthly * (months - 1) : monthly,
    };
  });
}
