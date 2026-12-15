"use client";

import { useApp } from "./AppProvider";
import type { SeedImeiStatus } from "@/lib/seed-data";

// Same colour meaning as the buyer verdicts: green = clean, blue = credit closed, amber = installment/overdue, rose = theft/loss.
const TONE: Record<SeedImeiStatus, string> = {
  CLEAN: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300",
  PAID_OFF: "bg-blue-50 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300",
  INSTALLMENT: "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300",
  STOLEN: "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300",
  LOST: "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300",
  MDM_LOCKED: "bg-amber-200 text-amber-900 dark:bg-amber-500/25 dark:text-amber-200",
};

/** Localized pill for a record status; unknown values fall back to the raw code. `label` overrides the text. */
export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const { t } = useApp();
  const known = status in TONE ? (status as SeedImeiStatus) : null;
  return (
    <span
      title={status}
      className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
        known ? TONE[known] : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
      }`}
    >
      {label ?? (known ? t.statusLabels[known] : status)}
    </span>
  );
}
