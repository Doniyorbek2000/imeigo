"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, CheckCircle2, Clock, ExternalLink, Gift, Loader2, Lock, LogIn, Ticket, Wallet } from "lucide-react";
import { useApp } from "../AppProvider";
import { ApplePayLogo, ClickLogo, PaymeLogo, TelegramMark } from "./PaymentLogos";
import type { StoredWalletTxn, WalletView } from "@/lib/wallet";
import type { TopupProvider, TopupProviders } from "@/lib/wallet-checkout";
import { AppScreenHeader } from "./AppScreenHeader";

type Data = WalletView & { providers: TopupProviders; promo?: { percent: number; codePercent: number } };
type ReturnState = "checking" | "received" | "notYet" | null;

const som = (n: number) => n.toLocaleString("ru-RU").replace(/,/g, " ");
const PRESETS = [20_000, 50_000, 100_000, 200_000];
const POLL_MS = 3_000;
const POLL_TRIES = 10;
// A provider credit this recent counts as the payment the user just came back from.
const RECENT_MS = 30 * 60 * 1000;

async function fetchWallet(): Promise<Data | null> {
  const res = await fetch("/api/wallet", { cache: "no-store" });
  return res.ok ? ((await res.json()) as Data) : null;
}

const creditedRecently = (history: StoredWalletTxn[], provider: string) =>
  history.some((h) => h.kind === "TOPUP" && h.createdBy === provider && Date.now() - new Date(h.createdAt).getTime() < RECENT_MS);

/** Balance, price per record, top-up through Payme, Click or the admin (website and store app) and the ledger. */
export function WalletScreen() {
  const { t, locale } = useApp();
  const w = t.app.wallet;
  const [data, setData] = useState<Data | null | undefined>(undefined);
  const [amount, setAmount] = useState("50000");
  const [provider, setProvider] = useState<TopupProvider | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [returned, setReturned] = useState<ReturnState>(null);

  const load = useCallback(async () => {
    try {
      const next = await fetchWallet();
      setData(next);
      return next;
    } catch {
      setData(null);
      return null;
    }
  }, []);

  // The store app opens Payme/Click in the phone's browser: on coming back, show the new balance.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      setBusy(false);
      void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [load]);

  useEffect(() => {
    const paid = new URLSearchParams(window.location.search).get("paid");
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const poll = async (left: number) => {
      const next = await load();
      if (cancelled || !paid) return;
      if (next && creditedRecently(next.history, paid)) return setReturned("received");
      if (left <= 0) return setReturned("notYet");
      timer = setTimeout(() => void poll(left - 1), POLL_MS);
    };

    if (paid === "payme" || paid === "click") {
      setReturned("checking");
      // Drop ?paid= so a reload or a shared link does not show the banner again.
      window.history.replaceState(null, "", window.location.pathname);
      void poll(POLL_TRIES);
    } else {
      void load();
    }
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [load]);

  const live: TopupProvider[] = data ? (["payme", "click"] as const).filter((p) => data.providers[p]) : [];
  const chosen = provider && live.includes(provider) ? provider : (live[0] ?? null);
  const amountNum = Number(amount || 0);

  const pay = async (e: FormEvent) => {
    e.preventDefault();
    if (!chosen) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/wallet/${chosen}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: amountNum, lang: locale === "uz-Cyrl" ? "uz" : locale }),
      });
      const body = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!res.ok || !body.url) {
        const key = body.error === "BAD_AMOUNT" || body.error === "PROVIDER_UNAVAILABLE" ? body.error : "GENERIC";
        throw new Error(w.errors[key]);
      }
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

      {returned && <ReturnBanner state={returned} text={w[returned]} />}

      {data && (
        <>
          <section className="rounded-3xl bg-gradient-to-br from-blue-700 to-blue-900 p-5 text-white">
            <p className="flex items-center gap-2 text-sm text-blue-100">
              <Wallet aria-hidden className="h-4 w-4" /> {w.balance}
            </p>
            <p className="mt-1 text-3xl font-extrabold tabular-nums">{som(data.balance)} so'm</p>
            <p className="mt-2 text-sm text-blue-100">{data.price > 0 ? w.priceLine.replace("{price}", som(data.price)) : w.freeLine}</p>
            {data.price > 0 && <p className="mt-0.5 text-sm text-blue-100">{w.recordsLeft.replace("{n}", String(Math.floor(data.balance / data.price)))}</p>}
            {!!data.promo?.percent && (
              <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-amber-300 px-3 py-1 text-sm font-bold text-amber-950">
                <Gift aria-hidden className="h-4 w-4" />
                {w.promo.banner.replace("{p}", String(data.promo.percent))}
              </p>
            )}
            {!!data.promo?.codePercent && <p className="mt-2 text-sm font-semibold text-amber-200">{w.promo.codePending.replace("{p}", String(data.promo.codePercent))}</p>}
          </section>

          <PromoCodeForm labels={w.promo} onApplied={() => void load()} />

            <section className="space-y-3 rounded-3xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">{w.topupTitle}</h2>
              {chosen ? (
                <form onSubmit={pay} className="space-y-3">
                  <fieldset className="space-y-2">
                    <legend className="mb-2 text-sm font-semibold text-slate-700 dark:text-slate-300">{w.method}</legend>
                    {live.map((p) => (
                      <ProviderOption
                        key={p}
                        provider={p}
                        checked={chosen === p}
                        onSelect={() => setProvider(p)}
                        hint={p === "payme" ? w.paymeHint : w.clickHint}
                        test={p === "payme" && data.providers.paymeTest ? w.testMode : null}
                        applePay={p === "click" && data.providers.applePay}
                      />
                    ))}
                  </fieldset>

                  <label htmlFor="wallet-amount" className="block text-sm font-semibold text-slate-700 dark:text-slate-300">
                    {w.amountLabel}
                  </label>
                  <input
                    id="wallet-amount"
                    inputMode="numeric"
                    autoComplete="off"
                    aria-describedby="wallet-limits"
                    value={amount ? som(amountNum) : ""}
                    onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 8))}
                    className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-base tabular-nums text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                  <p id="wallet-limits" className="text-xs text-slate-600 dark:text-slate-400">
                    {w.limits}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {PRESETS.map((v) => (
                      <button
                        key={v}
                        type="button"
                        aria-pressed={amountNum === v}
                        onClick={() => setAmount(String(v))}
                        className="min-h-9 rounded-full bg-slate-100 px-3 text-sm font-semibold text-slate-800 active:scale-95 aria-pressed:bg-blue-700 aria-pressed:text-white dark:bg-slate-800 dark:text-slate-100 dark:aria-pressed:bg-blue-600"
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
                    disabled={busy || amountNum < 1_000}
                    className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-blue-700 text-sm font-bold text-white active:scale-[0.98] disabled:opacity-60"
                  >
                    {busy && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
                    {w.payBtn.replace("{amount}", som(amountNum))}
                  </button>
                  <p className="flex items-start gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                    <Lock aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    {w.secure}
                  </p>
                </form>
              ) : (
                <p className="text-sm text-slate-600 dark:text-slate-400">{w.onlineSoon}</p>
              )}
              <AdminTopup username={data.providers.adminTelegram} title={w.adminTitle} hint={w.adminHint} note={w.adminNote} />
            </section>

          <History items={data.history} labels={w} />
        </>
      )}
    </div>
  );
}

function ProviderOption({
  provider,
  checked,
  onSelect,
  hint,
  test,
  applePay,
}: {
  provider: TopupProvider;
  checked: boolean;
  onSelect: () => void;
  hint: string;
  test: string | null;
  applePay: boolean;
}) {
  return (
    <label
      className={`flex min-h-16 cursor-pointer items-center gap-3 rounded-2xl border px-3 py-2 transition-colors ${checked ? "border-blue-600 bg-blue-50 dark:border-blue-500 dark:bg-blue-500/10" : "border-slate-200 dark:border-slate-700"}`}
    >
      <input type="radio" name="wallet-provider" value={provider} checked={checked} onChange={onSelect} className="h-4 w-4 shrink-0 accent-blue-700" />
      {provider === "payme" ? <PaymeLogo /> : <ClickLogo />}
      <span className="min-w-0 flex-1 text-xs text-slate-600 dark:text-slate-400">
        {hint}
        {test && <span className="ml-1 rounded-full bg-amber-100 px-1.5 py-0.5 font-semibold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">{test}</span>}
      </span>
      {applePay && <ApplePayLogo />}
    </label>
  );
}

type PromoLabels = ReturnType<typeof useApp>["t"]["app"]["wallet"]["promo"];
type CodeError = keyof PromoLabels["codeErrors"];

/** The account types a promo code once: so'm land at once, or a percent waits for the next top-up. */
function PromoCodeForm({ labels, onApplied }: { labels: PromoLabels; onApplied: () => void }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  const apply = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setResult(null);
    try {
      const res = await fetch("/api/wallet/promo-code", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; kind?: string; value?: number; error?: string };
      if (!res.ok || !body.ok) {
        const key = (body.error && body.error in labels.codeErrors ? body.error : "GENERIC") as CodeError;
        throw new Error(labels.codeErrors[key]);
      }
      const text = (body.kind === "AMOUNT" ? labels.codeAmount : labels.codePercent).replace("{v}", som(body.value ?? 0));
      setResult({ ok: true, text });
      setCode("");
      onApplied();
    } catch (err) {
      setResult({ ok: false, text: err instanceof Error ? err.message : labels.codeErrors.GENERIC });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={apply} className="space-y-2 rounded-3xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <label htmlFor="promo-code" className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
        <Ticket aria-hidden className="h-4 w-4 text-amber-600" />
        {labels.codeTitle}
      </label>
      <div className="flex gap-2">
        <input
          id="promo-code"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 32))}
          placeholder={labels.codePlaceholder}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          className="min-h-11 min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 font-mono text-base uppercase text-slate-900 placeholder:font-sans placeholder:normal-case focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
        />
        <button
          type="submit"
          disabled={busy || code.length < 3}
          className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-amber-500 px-4 text-sm font-bold text-amber-950 active:scale-95 disabled:opacity-50"
        >
          {busy && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
          {labels.codeBtn}
        </button>
      </div>
      {result && (
        <p role={result.ok ? "status" : "alert"} className={`text-sm font-semibold ${result.ok ? "text-emerald-700 dark:text-emerald-300" : "text-rose-700 dark:text-rose-300"}`}>
          {result.text}
        </p>
      )}
    </form>
  );
}

/** Manual top-up: opens a chat with the admin on Telegram. */
function AdminTopup({ username, title, hint, note }: { username: string; title: string; hint: string; note: string }) {
  return (
    <div className="space-y-2">
      <a
        href={`https://t.me/${username}`}
        target="_blank"
        rel="noopener noreferrer"
        className="flex min-h-16 items-center gap-3 rounded-2xl border border-slate-200 px-3 py-2 transition-colors hover:border-[#229ED9] active:scale-[0.99] dark:border-slate-700"
      >
        <TelegramMark />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold text-slate-900 dark:text-white">
            {title} · <span className="text-[#1d8fc4] dark:text-[#5cbcea]">@{username}</span>
          </span>
          <span className="block text-xs text-slate-600 dark:text-slate-400">{hint}</span>
        </span>
        <ExternalLink aria-hidden className="h-4 w-4 shrink-0 text-slate-500" />
      </a>
      <p className="text-xs text-slate-600 dark:text-slate-400">{note}</p>
    </div>
  );
}

function ReturnBanner({ state, text }: { state: Exclude<ReturnState, null>; text: string }) {
  const tone =
    state === "received"
      ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200"
      : state === "checking"
        ? "border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-200"
        : "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200";
  const Icon = state === "received" ? CheckCircle2 : state === "checking" ? Loader2 : Clock;
  return (
    <p role="status" aria-live="polite" className={`flex items-start gap-2 rounded-2xl border p-3 text-sm font-semibold ${tone}`}>
      <Icon aria-hidden className={`mt-0.5 h-4 w-4 shrink-0 ${state === "checking" ? "animate-spin" : ""}`} />
      {text}
    </p>
  );
}

function History({ items, labels }: { items: StoredWalletTxn[]; labels: { history: string; empty: string; kinds: Record<StoredWalletTxn["kind"], string> } }) {
  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <h2 className="text-base font-bold text-slate-900 dark:text-white">{labels.history}</h2>
      {items.length === 0 ? (
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{labels.empty}</p>
      ) : (
        <ul className="mt-2 divide-y divide-slate-200 dark:divide-slate-800">
          {items.map((h) => {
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
                  <span className="block text-sm font-semibold text-slate-900 dark:text-white">{labels.kinds[h.kind]}</span>
                  <span className="block truncate text-xs text-slate-600 dark:text-slate-400">
                    {h.note ?? ""} · {new Date(h.createdAt).toLocaleString("ru-RU", { dateStyle: "short", timeStyle: "short" })}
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
  );
}
