"use client";

import { useState } from "react";
import Link from "next/link";
import { History, Search } from "lucide-react";
import { useApp } from "../AppProvider";
import { clearRecentChecks, useRecentChecks } from "../RecentChecks";
import { BRAND_MARK_DATA_URI } from "@/lib/brand-mark";
import { CheckRow } from "./CheckRow";
import type { RiskVerdict } from "@/lib/imei-service";

type Filter = "all" | "clean" | "risky";

/** Verdicts with no risk on record; "not in database" is no risk, just no data. */
const SAFE_VERDICTS = new Set<RiskVerdict>(["CLEAN", "PAID_OFF", "NOT_FOUND"]);

/** Kit screen _6: this device's checks with filter chips. */
export function HistoryScreen() {
  const { t } = useApp();
  const h = t.app.history;
  const all = useRecentChecks();
  const [filter, setFilter] = useState<Filter>("all");

  const items = all.filter((c) =>
    filter === "all" ? true : filter === "clean" ? SAFE_VERDICTS.has(c.verdict) : !SAFE_VERDICTS.has(c.verdict),
  );
  const chips: Array<{ id: Filter; label: string }> = [
    { id: "all", label: h.filters.all },
    { id: "clean", label: h.filters.clean },
    { id: "risky", label: h.filters.risky },
  ];

  return (
    <div className="mx-auto max-w-md space-y-4 px-4 py-4 standalone:pt-[calc(env(safe-area-inset-top)+1rem)] sm:max-w-2xl sm:py-8">
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <img src={BRAND_MARK_DATA_URI} alt="" width={40} height={40} className="hidden h-10 w-10 standalone:block" />
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{h.title}</h1>
        </div>
        <span className="text-sm font-semibold text-slate-600 dark:text-slate-400">{h.total.replace("{count}", String(all.length))}</span>
      </header>

      {all.length > 0 && (
        <div role="group" aria-label={h.title} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {chips.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={filter === c.id}
              onClick={() => setFilter(c.id)}
              className={`min-h-10 shrink-0 rounded-full border px-4 text-sm font-semibold transition-colors ${
                filter === c.id
                  ? "border-blue-700 bg-blue-700 text-white dark:border-blue-400 dark:bg-blue-400 dark:text-slate-950"
                  : "border-slate-200 bg-white text-slate-700 active:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      )}

      {all.length === 0 ? (
        <div className="flex flex-col items-center rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900">
          <span aria-hidden className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">
            <History className="h-7 w-7" />
          </span>
          <p className="mt-4 font-bold text-slate-900 dark:text-white">{h.empty}</p>
          <Link
            href="/check"
            className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-full bg-blue-700 px-5 text-sm font-bold text-white active:bg-blue-800"
          >
            <Search aria-hidden className="h-4 w-4" />
            {h.emptyCta}
          </Link>
        </div>
      ) : (
        <>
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
              className="min-h-11 px-3 text-sm font-semibold text-rose-700 active:text-rose-900 dark:text-rose-400"
            >
              {h.clear}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
