"use client";

import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import { useApp } from "./AppProvider";
import type { ImeiLookupResponse, RiskVerdict } from "@/lib/imei-service";
import { deviceName } from "@/lib/device-name";

const STORAGE_KEY = "imego_recent_checks";
const MAX_ITEMS = 50; // the app History tab lists them all; the website card shows the first few
const CARD_ITEMS = 6;
const CHANGE_EVENT = "imego:recent-changed";

export type RecentCheck = { imei: string; device: string; verdict: RiskVerdict; at: number };

// Index into t.home.verdicts (clean, installment, overdue, danger, paid off, not found), the dot colour and the status pill.
export const VERDICT_VIEW: Record<RiskVerdict, { index: number; dot: string; pill: string }> = {
  CLEAN: { index: 0, dot: "bg-emerald-500", pill: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300" },
  INSTALLMENT: { index: 1, dot: "bg-amber-500", pill: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300" },
  OVERDUE: { index: 2, dot: "bg-amber-600", pill: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300" },
  DANGER: { index: 3, dot: "bg-rose-500", pill: "bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300" },
  PAID_OFF: { index: 4, dot: "bg-sky-500", pill: "bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300" },
  NOT_FOUND: { index: 5, dot: "bg-slate-400", pill: "bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-200" },
};

function readRecent(): RecentCheck[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (r): r is RecentCheck =>
        typeof r?.imei === "string" && /^\d{15}$/.test(r.imei) && typeof r.device === "string" && r.verdict in VERDICT_VIEW,
    );
  } catch {
    return [];
  }
}

export function clearRecentChecks() {
  writeRecent([]);
}

function writeRecent(items: RecentCheck[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // storage full or blocked (private mode): history is a convenience, the check itself already worked
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** Kept on this device only: the newest check first, one row per IMEI. */
export function rememberCheck(result: ImeiLookupResponse) {
  const imei = result.luhn.normalized;
  const device = deviceName(result.device);
  const entry: RecentCheck = { imei, device, verdict: result.verdict, at: Date.now() };
  writeRecent([entry, ...readRecent().filter((r) => r.imei !== imei)].slice(0, MAX_ITEMS));
}

/** This device's check history, newest first; re-reads when a check is added or cleared. */
export function useRecentChecks(): RecentCheck[] {
  const [items, setItems] = useState<RecentCheck[]>([]);
  useEffect(() => {
    const sync = () => setItems(readRecent());
    sync();
    window.addEventListener(CHANGE_EVENT, sync);
    return () => window.removeEventListener(CHANGE_EVENT, sync);
  }, []);
  return items;
}

type Props = { onPick: (imei: string) => void; className?: string };

export function RecentChecks({ onPick, className = "" }: Props) {
  const { t } = useApp();
  const items = useRecentChecks().slice(0, CARD_ITEMS);

  if (items.length === 0) return null;

  return (
    <section aria-labelledby="recent-title" className={className}>
      <div className="flex items-center justify-between px-1">
        <h2 id="recent-title" className="text-sm font-bold text-slate-900 dark:text-white">
          {t.hero.recentTitle}
        </h2>
        <button
          type="button"
          onClick={() => writeRecent([])}
          className="min-h-11 px-2 text-sm font-semibold text-slate-500 active:text-slate-900 dark:text-slate-400 dark:active:text-white"
        >
          {t.hero.recentClear}
        </button>
      </div>
      <ul className="divide-y divide-slate-200 overflow-hidden rounded-2xl bg-white dark:divide-slate-800 dark:bg-slate-900">
        {items.map((r) => {
          const view = VERDICT_VIEW[r.verdict];
          return (
            <li key={r.imei}>
              <button
                type="button"
                onClick={() => onPick(r.imei)}
                className="flex min-h-16 w-full items-center gap-3 px-4 py-2.5 text-left transition-colors active:bg-slate-100 dark:active:bg-slate-800"
              >
                <span aria-hidden className={`h-2.5 w-2.5 shrink-0 rounded-full ${view.dot}`} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-slate-900 dark:text-white">{r.device || "IMEI"}</span>
                  <span className="block font-mono text-xs text-slate-500 dark:text-slate-400">{r.imei}</span>
                </span>
                <span className="shrink-0 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {t.home.verdicts[view.index]?.title}
                </span>
                <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-slate-400" />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
