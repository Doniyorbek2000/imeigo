"use client";

import React from "react";
import { AlertTriangle, SearchX } from "lucide-react";
import { useApp } from "./AppProvider";

type Props = {
  /** One IMEI, or both read from a box label. */
  imeis: string[];
  checkedAt: string;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
};

/** Model code, serial and check digit apart, to compare with the box. Gaps are margins: a copy keeps 15 plain digits. */
function ImeiDigits({ imei }: { imei: string }) {
  return (
    <span className="font-mono text-lg font-semibold text-slate-900 sm:text-xl dark:text-white">
      {imei.slice(0, 8)}
      <span className="mx-2">{imei.slice(8, 14)}</span>
      {imei.slice(14)}
    </span>
  );
}

/** Result for an IMEI nobody registered: no data, which is neither good nor bad news, so the warning carries the weight. */
export function NotFoundCard({ imeis, checkedAt, headingRef }: Props) {
  const { t } = useApp();
  const r = t.result;

  return (
    <div className="overflow-hidden rounded-3xl border border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900">
      <div className="p-5 sm:p-6">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-100">
          <SearchX aria-hidden="true" className="h-6 w-6" />
        </span>
        <h2
          id="verdict-title"
          ref={headingRef}
          tabIndex={-1}
          className="mt-4 text-balance text-2xl font-bold leading-tight tracking-tight text-slate-900 outline-none dark:text-white"
        >
          {r.notFoundTitle}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{r.notFoundDesc}</p>

        <dl className="mt-5 divide-y divide-slate-200 rounded-2xl bg-slate-100 px-4 dark:divide-slate-700 dark:bg-slate-800">
          {imeis.map((imei, i) => (
            <div key={imei} className="py-3">
              <dt className="text-xs text-slate-600 dark:text-slate-400">{imeis.length > 1 ? `IMEI ${i + 1}` : r.imeiNumber}</dt>
              <dd className="mt-0.5">
                <ImeiDigits imei={imei} />
              </dd>
            </div>
          ))}
        </dl>

        <dl className="mt-4 space-y-2.5 text-sm">
          {[r.summaryCredit, r.summaryTheft].map((label) => (
            <div key={label} className="flex items-baseline justify-between gap-3">
              <dt className="text-slate-600 dark:text-slate-400">{label}</dt>
              <dd className="font-semibold text-slate-700 dark:text-slate-200">{r.summaryNone}</dd>
            </div>
          ))}
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-slate-600 dark:text-slate-400">{r.checkedAt}</dt>
            <dd className="tabular-nums text-slate-700 dark:text-slate-200">
              <time dateTime={checkedAt}>{new Date(checkedAt).toLocaleString("ru-RU", { dateStyle: "short", timeStyle: "short" })}</time>
            </dd>
          </div>
        </dl>
      </div>

      <div className="flex items-start gap-3 bg-amber-100 px-5 py-4 text-amber-900 sm:px-6 dark:bg-amber-500/15 dark:text-amber-200">
        <AlertTriangle aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />
        <div>
          <p className="text-base font-bold leading-snug">{r.notFoundWarningTitle}</p>
          <p className="mt-0.5 text-sm leading-relaxed">{r.notFoundWarning}</p>
        </div>
      </div>
    </div>
  );
}
