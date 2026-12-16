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
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-4 text-center">
      <TriangleAlert aria-hidden className="h-12 w-12 text-amber-500" />
      <h1 className="mt-4 text-2xl font-bold">Xatolik yuz berdi</h1>
      <p className="mt-2 text-sm opacity-80">Sahifani ochib bo&apos;lmadi. Qayta urinib ko&apos;ring yoki panelga qayting.</p>
      {error.digest && <p className="mt-2 font-mono text-xs opacity-60">Kod: {error.digest}</p>}
      <div className="mt-6 flex gap-3">
        <button type="button" onClick={reset} className="btn-primary px-5">
          Qayta urinish
        </button>
        <Link href="/dashboard" className="btn-secondary px-5">
          Panel
        </Link>
      </div>
    </main>
  );
}
