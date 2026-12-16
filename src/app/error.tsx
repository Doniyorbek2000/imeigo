"use client";

import { useEffect } from "react";
import Link from "next/link";
import { TriangleAlert } from "lucide-react";

/** Shown when a page throws: without it a crash shows Next's bare English error screen. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[page-error]", error.digest ?? "", error);
  }, [error]);

  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-4 py-24 text-center">
      <TriangleAlert aria-hidden className="h-12 w-12 text-amber-500" />
      <h1 className="mt-4 text-2xl font-extrabold text-slate-900 dark:text-white">Xatolik yuz berdi</h1>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
        Sahifani ochib bo&apos;lmadi. Qayta urinib ko&apos;ring yoki bosh sahifaga qayting.
      </p>
      {error.digest && <p className="mt-2 font-mono text-xs text-slate-400">Kod: {error.digest}</p>}
      <div className="mt-6 flex gap-3">
        <button
          type="button"
          onClick={reset}
          className="inline-flex min-h-11 items-center rounded-xl bg-blue-600 px-5 text-sm font-bold text-white transition-colors hover:bg-blue-700"
        >
          Qayta urinish
        </button>
        <Link
          href="/"
          className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 px-5 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          Bosh sahifa
        </Link>
      </div>
    </div>
  );
}
