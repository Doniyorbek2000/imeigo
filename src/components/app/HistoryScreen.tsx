"use client";

import { useState } from "react";
import Link from "next/link";
import { History, Search, ShieldAlert, ShieldCheck, Trash2, type LucideIcon } from "lucide-react";
import { useApp } from "../AppProvider";
import { clearRecentChecks, useRecentChecks } from "../RecentChecks";
import { CheckRow } from "./CheckRow";
import { ShieldBadge } from "./ShieldBadge";
import type { RiskVerdict } from "@/lib/imei-service";

type Filter = "all" | "clean" | "risky";

/** Verdicts with no risk on record; "not in database" is no risk, just no data. */
const SAFE_VERDICTS = new Set<RiskVerdict>(["CLEAN", "PAID_OFF", "NOT_FOUND"]);

const CARD =
  "rounded-[1.75rem] border border-white bg-white/90 shadow-[0_10px_30px_-12px_rgba(13,148,136,0.25)] dark:border-slate-800 dark:bg-slate-900/90";

/** Kit screen _6: this device's checks; the counter tiles are also the filter. */
export function HistoryScreen() {
  const { t } = useApp();
  const h = t.app.history;
  const all = useRecentChecks();
  const [filter, setFilter] = useState<Filter>("all");

  const safeCount = all.filter((c) => SAFE_VERDICTS.has(c.verdict)).length;
  const items = all.filter((c) =>
    filter === "all" ? true : filter === "clean" ? SAFE_VERDICTS.has(c.verdict) : !SAFE_VERDICTS.has(c.verdict),
  );
  const tiles: Array<{ id: Filter; label: string; value: number; icon: LucideIcon; badge: string }> = [
    { id: "all", label: h.filters.all, value: all.length, icon: History, badge: "bg-teal-100 text-teal-700 dark:bg-teal-500/20 dark:text-teal-300" },
    { id: "clean", label: h.filters.clean, value: safeCount, icon: ShieldCheck, badge: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300" },
    { id: "risky", label: h.filters.risky, value: all.length - safeCount, icon: ShieldAlert, badge: "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300" },
  ];

  return (
    <div className="relative isolate mx-auto max-w-md space-y-4 px-4 pb-6 pt-2 standalone:pt-[calc(env(safe-area-inset-top)+0.5rem)] sm:max-w-2xl sm:py-8">
      {/* Mint glow behind the heading, as on the profile screen. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 -top-16 -z-10 h-80 bg-[radial-gradient(60%_55%_at_85%_10%,rgba(45,212,191,0.35),transparent_70%),radial-gradient(45%_40%_at_10%_30%,rgba(167,243,208,0.35),transparent_70%)] dark:opacity-40"
      />

      <header className="pb-1 pt-2 text-center">
        <h1 className="font-display text-[1.7rem] font-extrabold leading-tight text-slate-900 dark:text-white">{h.title}</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{h.total.replace("{count}", String(all.length))}</p>
      </header>

      {all.length === 0 ? (
        <div className={`flex flex-col items-center px-6 py-10 text-center ${CARD}`}>
          <ShieldBadge className="h-28 w-28 drop-shadow-[0_8px_14px_rgba(15,118,110,0.35)]" />
          <p className="mt-3 font-display text-lg font-extrabold text-slate-900 dark:text-white">{h.empty}</p>
          <Link
            href="/check"
            className="mt-5 inline-flex min-h-12 items-center gap-2 rounded-2xl bg-gradient-to-r from-teal-700 via-teal-600 to-emerald-500 px-6 text-sm font-bold text-white shadow-[0_10px_24px_-12px_rgba(15,118,110,0.8)] transition-transform active:scale-95"
          >
            <Search aria-hidden className="h-4 w-4" />
            {h.emptyCta}
          </Link>
        </div>
      ) : (
        <>
          <div role="group" aria-label={h.title} className={`grid grid-cols-3 gap-1 p-1.5 ${CARD}`}>
            {tiles.map(({ id, label, value, icon: Icon, badge }) => (
              <button
                key={id}
                type="button"
                aria-pressed={filter === id}
                onClick={() => setFilter(id)}
                className={`flex min-h-16 items-center justify-center gap-2 rounded-[1.25rem] border px-1.5 transition-colors ${
                  filter === id
                    ? "border-teal-300 bg-gradient-to-br from-teal-50 to-emerald-50 shadow-sm dark:border-teal-500/40 dark:from-teal-500/15 dark:to-emerald-500/10"
                    : "border-transparent active:bg-slate-100 dark:active:bg-slate-800"
                }`}
              >
                <span aria-hidden className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${badge}`}>
                  <Icon className="h-4.5 w-4.5" />
                </span>
                <span className="min-w-0 text-left">
                  <span className="block font-display text-lg font-extrabold leading-none text-slate-900 dark:text-white">{value}</span>
                  <span className="mt-1 block text-[11px] font-medium leading-tight text-slate-600 dark:text-slate-400">{label}</span>
                </span>
              </button>
            ))}
          </div>

          <ul className="space-y-2.5">
            {items.map((c) => (
              <li key={c.imei}>
                <CheckRow check={c} />
              </li>
            ))}
          </ul>

          <div className="flex flex-col items-center gap-1 pt-2 text-center">
            <p className="text-xs text-slate-500 dark:text-slate-400">{h.localNote}</p>
            <button
              type="button"
              onClick={clearRecentChecks}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm font-semibold text-rose-700 transition-colors active:bg-rose-50 dark:text-rose-400 dark:active:bg-rose-500/10"
            >
              <Trash2 aria-hidden className="h-4 w-4" />
              {h.clear}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
