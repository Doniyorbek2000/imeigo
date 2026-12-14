"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, CreditCard, Loader2, LogIn, Wallet } from "lucide-react";
import { useApp } from "../AppProvider";
import type { WalletView } from "@/lib/wallet";
import { AppScreenHeader } from "./AppScreenHeader";

type Data = WalletView & { payme: boolean };

const som = (n: number) => n.toLocaleString("ru-RU").replace(/,/g, " ");

/** Balance, price per record, top-up (website only) and the ledger. */
export function WalletScreen() {
  const { t } = useApp();
  const w = t.app.wallet;
  const [data, setData] = useState<Data | null | undefined>(undefined);
  const [amount, setAmount] = useState("50000");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Store apps must sell digital credit through their own billing, so the installed app shows no top-up.
  const [inStoreApp, setInStoreApp] = useState(false);

  useEffect(() => {
    setInStoreApp(/IMEIUZApp/.test(navigator.userAgent));
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/wallet", { cache: "no-store" });
        if (cancelled) return;
        setData(res.ok ? ((await res.json()) as Data) : null);
      } catch {
        if (!cancelled) setData(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const payWithPayme = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/wallet/payme", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: Number(amount.replace(/\D/g, "")) }),
      });
      const body = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!res.ok || !body.url) throw new Error(body.error === "BAD_AMOUNT" ? w.errors.BAD_AMOUNT : w.errors.GENERIC);
      window.location.href = body.url;
    } catch (err) {
      setError(err instanceof Error ? err.message : w.errors.GENERIC);
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md space-y-4 px-4 py-4 standalone:pt-[calc(env(safe-area-inset-top)+1rem)] sm:py-8">
      <AppScreenHeader title={w.title} />

      {data === undefined && (
        <div role="status" aria-busy="true" className="flex h-40 items-center justify-center rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <Loader2 aria-hidden className="h-6 w-6 animate-spin text-blue-700" />
        </div>
      )}

      {data === null && (
        <section className="rounded-3xl bg-gradient-to-br from-blue-700 to-blue-900 p-5 text-white">
          <h2 className="text-lg font-bold">{t.app.profile.guestTitle}</h2>
          <Link href="/login" className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-bold text-blue-900 active:scale-95">
            <LogIn aria-hidden className="h-4 w-4" />
            {t.app.profile.loginBtn}
          </Link>
        </section>
      )}

      {data && (
        <>
          <section className="rounded-3xl bg-gradient-to-br from-blue-700 to-blue-900 p-5 text-white">
            <p className="flex items-center gap-2 text-sm text-blue-100">
              <Wallet aria-hidden className="h-4 w-4" /> {w.balance}
            </p>
            <p className="mt-1 text-3xl font-extrabold tabular-nums">{som(data.balance)} so'm</p>
            <p className="mt-2 text-sm text-blue-100">{data.price > 0 ? w.priceLine.replace("{price}", som(data.price)) : w.freeLine}</p>
          </section>

          {!inStoreApp && (
            <section className="space-y-3 rounded-3xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">{w.topupTitle}</h2>
              {data.payme ? (
                <form onSubmit={payWithPayme} className="space-y-3">
                  <label htmlFor="wallet-amount" className="block text-sm font-semibold text-slate-700 dark:text-slate-300">
                    {w.amountLabel}
                  </label>
                  <input
                    id="wallet-amount"
                    inputMode="numeric"
                    autoComplete="off"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 8))}
                    className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-base tabular-nums text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                  <div className="flex flex-wrap gap-2">
                    {[20000, 50000, 100000].map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setAmount(String(v))}
                        className="min-h-9 rounded-full bg-slate-100 px-3 text-sm font-semibold text-slate-800 active:scale-95 dark:bg-slate-800 dark:text-slate-100"
                      >
                        {som(v)}
                      </button>
                    ))}
                  </div>
                  {error && (
                    <p role="alert" className="text-sm font-semibold text-rose-700 dark:text-rose-300">
                      {error}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={busy}
                    className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-blue-700 text-sm font-bold text-white active:scale-[0.98] disabled:opacity-60"
                  >
                    {busy ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <CreditCard aria-hidden className="h-4 w-4" />}
                    {w.payme}
                  </button>
                </form>
              ) : (
                <p className="text-sm text-slate-600 dark:text-slate-400">{w.paymeSoon}</p>
              )}
              <p className="text-sm text-slate-600 dark:text-slate-400">{w.adminTopup}</p>
            </section>
          )}

          <section className="rounded-3xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">{w.history}</h2>
            {data.history.length === 0 ? (
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{w.empty}</p>
            ) : (
              <ul className="mt-2 divide-y divide-slate-200 dark:divide-slate-800">
                {data.history.map((h) => {
                  const plus = h.amount > 0;
                  return (
                    <li key={h.id} className="flex items-center gap-3 py-2.5">
                      <span
                        aria-hidden
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${plus ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300" : "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300"}`}
                      >
                        {plus ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-slate-900 dark:text-white">{w.kinds[h.kind]}</span>
                        <span className="block truncate text-xs text-slate-600 dark:text-slate-400">
                          {h.note ?? ""} · {h.createdAt.slice(0, 16).replace("T", " ")}
                        </span>
                      </span>
                      <span className={`text-sm font-bold tabular-nums ${plus ? "text-emerald-700 dark:text-emerald-300" : "text-rose-700 dark:text-rose-300"}`}>
                        {plus ? "+" : "−"}
                        {som(Math.abs(h.amount))}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
