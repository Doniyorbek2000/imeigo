"use client";

import Link from "next/link";
import { Smartphone } from "lucide-react";
import { useApp } from "../AppProvider";
import { VERDICT_VIEW, type RecentCheck } from "../RecentChecks";

/** dd.mm.yyyy in every locale: the kit's date style, and unambiguous for Uzbek readers. */
function shortDate(at: number): string {
  return new Date(at).toLocaleDateString("ru-RU");
}

/** One past check as a card (kit "So'nggi faoliyatlar"); tapping it re-runs the check. */
export function CheckRow({ check }: { check: RecentCheck }) {
  const { t } = useApp();
  const view = VERDICT_VIEW[check.verdict];
  return (
    <Link
      href={`/check?imei=${check.imei}`}
      className="flex min-h-[4.5rem] items-center gap-3 rounded-[1.5rem] border border-slate-200/80 bg-white px-3.5 py-3 shadow-[0_8px_24px_-16px_rgba(15,23,42,0.3)] transition-colors active:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:active:bg-slate-800"
    >
      <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-teal-50 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300">
        <Smartphone className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-bold text-slate-900 dark:text-white">{check.device || "IMEI"}</span>
        <span className="block truncate font-mono text-xs text-slate-500 dark:text-slate-400">IMEI: {check.imei}</span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${view.pill}`}>{t.home.verdicts[view.index]?.title}</span>
        <span className="text-xs text-slate-500 dark:text-slate-400">{shortDate(check.at)}</span>
      </span>
    </Link>
  );
}
