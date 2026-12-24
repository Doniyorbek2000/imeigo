"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  Gift,
  History as HistoryIcon,
  Loader2,
  Lock,
  LogIn,
  Ticket,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { useApp } from "../AppProvider";
import { ApplePayLogo, ClickLogo, PaymeLogo, TelegramMark } from "./PaymentLogos";
import type { StoredWalletTxn, WalletView } from "@/lib/wallet";
import type { TopupProvider, TopupProviders } from "@/lib/wallet-checkout";
import { AppScreenHeader } from "./AppScreenHeader";
import { AppleTopup } from "./AppleTopup";
import { ScreenGlow } from "./ScreenGlow";

type Data = WalletView & { providers: TopupProviders; promo?: { percent: number; codePercent: number }; appleAccountToken: string };
type ReturnState = "checking" | "received" | "notYet" | null;

const som = (n: number) => n.toLocaleString("ru-RU").replace(/,/g, " ");
const PRESETS = [20_000, 50_000, 100_000, 200_000];
const POLL_MS = 3_000;
const POLL_TRIES = 10;
// Came back in another browser, so what was there before is unknown: a credit this recent counts as the payment.
const RECENT_MS = 30 * 60 * 1000;

const CARD =
  "rounded-[1.75rem] border border-white bg-white/90 p-4 shadow-[0_10px_30px_-12px_rgba(13,148,136,0.25)] dark:border-slate-800 dark:bg-slate-900/90";
const HERO =
  "relative overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-teal-500 via-teal-700 to-teal-900 text-white shadow-[0_16px_36px_-14px_rgba(15,118,110,0.7)]";

/** Card heading: coloured icon tile and title, as in the profile menu. */
function SectionTitle({ icon: Icon, tone, children }: { icon: LucideIcon; tone: string; children: React.ReactNode }) {
  return (
    <h2 className="flex items-center gap-3 text-base font-bold text-slate-900 dark:text-white">
      <span aria-hidden className={`flex h-10 w-10 items-center justify-center rounded-2xl text-white shadow-sm ${tone}`}>
        <Icon className="h-5 w-5" />
      </span>
      {children}
    </h2>
  );
}

/** The wallet, or null for a guest; throws when the server or the network fails. */
async function fetchWallet(): Promise<Data | null> {
  const res = await fetch("/api/wallet", { cache: "no-store" });
  if (res.status === 401) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as Data;
}

/** The payment started on this device: its provider and that provider's newest top-up before it. */
type Pending = { provider: TopupProvider; lastId: string | null };
const PENDING_KEY = "imego_topup";

const newestTopup = (history: StoredWalletTxn[], provider: string) => history.find((h) => h.kind === "TOPUP" && h.createdBy === provider)?.id ?? null;

function savePending(pending: Pending | null): void {
  try {
    if (pending) sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending));
    else sessionStorage.removeItem(PENDING_KEY);
  } catch {
    // Private mode: the return check falls back to "credited recently".
  }
}

function readPending(): Pending | null {
  try {
    return JSON.parse(sessionStorage.getItem(PENDING_KEY) ?? "null") as Pending | null;
  } catch {
    return null;
  }
}

const creditedRecently = (history: StoredWalletTxn[], provider: string) =>
  history.some((h) => h.kind === "TOPUP" && h.createdBy === provider && Date.now() - new Date(h.createdAt).getTime() < RECENT_MS);

/**
 * Balance, price per record, top-up through Payme, Click or the admin (website and Play app) and the ledger.
 * `appleIap`: the App Store build, where only In-App Purchase may top up (no Payme/Click, promo codes or admin chat).
 */
export function WalletScreen({ appleIap = false }: { appleIap?: boolean }) {
  const { t, locale } = useApp();
  const w = t.app.wallet;
  const [data, setData] = useState<Data | null | undefined>(undefined);
  const [amount, setAmount] = useState("50000");
  const [provider, setProvider] = useState<TopupProvider | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [returned, setReturned] = useState<ReturnState>(null);

  const [loadFailed, setLoadFailed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // Only the newest check may go on: a second return, or leaving the page, ends the one before.
  const checkNo = useRef(0);

  const load = useCallback(async () => {
    try {
      const next = await fetchWallet();
      setData(next);
      setLoadFailed(false);
      return next;
    } catch {
      setLoadFailed(true); // what is already on the screen stays
      return null;
    }
  }, []);

  /** Asks for the wallet until the payment shows up, then says so. */
  const checkPayment = useCallback(
    (paidWith: TopupProvider) => {
      const pending = readPending();
      const isCredited = (history: StoredWalletTxn[]) =>
        pending?.provider === paidWith ? newestTopup(history, paidWith) !== pending.lastId : creditedRecently(history, paidWith);
      const mine = ++checkNo.current;
      const poll = async (left: number) => {
        const next = await load();
        if (mine !== checkNo.current) return;
        const isReceived = Boolean(next && isCredited(next.history));
        if (isReceived || left <= 0) {
          savePending(null);
          return setReturned(isReceived ? "received" : "notYet");
        }
        timer.current = setTimeout(() => void poll(left - 1), POLL_MS);
      };
      clearTimeout(timer.current);
      setReturned("checking");
      void poll(POLL_TRIES);
    },
    [load],
  );

  useEffect(() => {
    const paid = new URLSearchParams(window.location.search).get("paid");
    if (paid === "payme" || paid === "click") {
      // Drop ?paid= so a reload or a shared link does not show the banner again.
      window.history.replaceState(null, "", window.location.pathname);
      checkPayment(paid);
    } else {
      void load();
    }
    // The store app opens Payme/Click in the phone's browser: on coming back, look for the payment.
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      setBusy(false);
      const pending = readPending();
      if (pending) checkPayment(pending.provider);
      else void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      checkNo.current++;
      clearTimeout(timer.current);
    };
  }, [load, checkPayment]);

  const reload = useCallback(() => void load(), [load]);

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
      savePending({ provider: chosen, lastId: newestTopup(data?.history ?? [], chosen) });
      window.location.href = body.url;
    } catch (err) {
      setError(err instanceof Error ? err.message : w.errors.GENERIC);
      setBusy(false);
    }
  };

  return (
    <div className="relative isolate mx-auto max-w-md space-y-4 px-4 pb-6 pt-4 standalone:pt-[calc(env(safe-area-inset-top)+1rem)] sm:py-8">
      {/* Mint glow behind the heading, as on the other app screens. */}
      <ScreenGlow />
      <AppScreenHeader title={w.title} backHref="/profile" />

      {loadFailed && (
        <div role="alert" className={`space-y-3 ${CARD}`}>
          <p className="text-sm font-semibold text-rose-700 dark:text-rose-300">{w.errors.GENERIC}</p>
          <button type="button" onClick={() => void load()} className="min-h-11 rounded-2xl bg-teal-50 px-5 text-sm font-bold text-teal-900 active:scale-95 dark:bg-teal-500/15 dark:text-teal-100">
            {w.retry}
          </button>
        </div>
      )}

      {data === undefined && !loadFailed && (
        <div role="status" aria-busy="true" className={`flex h-40 items-center justify-center ${CARD}`}>
          <Loader2 aria-hidden className="h-6 w-6 animate-spin text-teal-600" />
        </div>
      )}

      {data === null && (
        <section className={`${HERO} p-5`}>
          <h2 className="relative text-lg font-bold">{t.app.profile.guestTitle}</h2>
          <Link href="/login" className="relative mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-bold text-teal-900 active:scale-95">
            <LogIn aria-hidden className="h-4 w-4" />
            {t.app.profile.loginBtn}
          </Link>
        </section>
      )}

      {returned && <ReturnBanner state={returned} text={w[returned]} />}

      {data && (
        <>
          <section className={`${HERO} p-5`}>
            <Wallet aria-hidden className="pointer-events-none absolute -bottom-6 -right-4 h-36 w-36 text-white/10" strokeWidth={1.4} />
            <p className="relative flex items-center gap-2.5 text-sm font-medium text-teal-50">
              <span aria-hidden className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20">
                <Wallet className="h-5 w-5" />
              </span>
              {w.balance}
            </p>
            <p className="relative mt-3 font-display text-4xl font-black tabular-nums tracking-tight">
              {som(data.balance)} <span className="text-2xl font-extrabold text-teal-100">so'm</span>
            </p>
            <div className="relative mt-4 flex flex-wrap gap-2 text-xs font-semibold">
              <span className="rounded-full bg-white/15 px-3 py-1.5 text-white ring-1 ring-white/20">
                {data.price > 0 ? w.priceLine.replace("{price}", som(data.price)) : w.freeLine}
              </span>
              {data.price > 0 && (
                <span className="rounded-full bg-white/15 px-3 py-1.5 text-white ring-1 ring-white/20">
                  {w.recordsLeft.replace("{n}", String(Math.floor(data.balance / data.price)))}
                </span>
              )}
            </div>
            {!appleIap && !!data.promo?.percent && (
              <p className="relative mt-3 inline-flex items-center gap-1.5 rounded-full bg-amber-300 px-3 py-1 text-sm font-bold text-amber-950">
                <Gift aria-hidden className="h-4 w-4" />
                {w.promo.banner.replace("{p}", String(data.promo.percent))}
              </p>
            )}
            {!appleIap && !!data.promo?.codePercent && <p className="relative mt-2 text-sm font-semibold text-amber-200">{w.promo.codePending.replace("{p}", String(data.promo.codePercent))}</p>}
          </section>

          {appleIap ? (
            <AppleTopup accountToken={data.appleAccountToken} labels={w.apple} onCredited={reload} className={CARD} />
          ) : (
            <>
          <PromoCodeForm labels={w.promo} onApplied={reload} />

            <section className={`space-y-4 ${CARD}`}>
              <SectionTitle icon={CreditCard} tone="bg-gradient-to-br from-teal-500 to-emerald-700">{w.topupTitle}</SectionTitle>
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
                    className="min-h-14 w-full rounded-2xl border-2 border-slate-100 bg-slate-50 px-4 font-display text-xl font-extrabold tabular-nums text-slate-900 focus:border-teal-400 focus:bg-white focus:outline-none focus:ring-4 focus:ring-teal-500/15 dark:border-slate-800 dark:bg-slate-950 dark:text-white"
                  />
                  <p id="wallet-limits" className="text-xs text-slate-600 dark:text-slate-400">
                    {w.limits}
                  </p>
                  <div className="grid grid-cols-4 gap-2">
                    {PRESETS.map((v) => (
                      <button
                        key={v}
                        type="button"
                        aria-pressed={amountNum === v}
                        onClick={() => setAmount(String(v))}
                        className="min-h-11 rounded-xl border-2 border-slate-100 bg-slate-50 px-1 text-xs font-bold tabular-nums text-slate-800 transition-colors active:scale-95 aria-pressed:border-teal-400 aria-pressed:bg-teal-50 aria-pressed:text-teal-900 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-100 dark:aria-pressed:border-teal-500/60 dark:aria-pressed:bg-teal-500/15 dark:aria-pressed:text-white"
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
                    className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-teal-700 via-teal-600 to-emerald-500 text-base font-bold text-white shadow-[0_10px_24px_-12px_rgba(15,118,110,0.8)] transition-transform active:scale-[0.98] disabled:opacity-60"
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
            </>
          )}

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
      className={`flex min-h-16 cursor-pointer items-center gap-3 rounded-2xl border-2 px-3 py-2 transition-colors ${checked ? "border-teal-400 bg-gradient-to-br from-teal-50 to-emerald-50 dark:border-teal-500/60 dark:from-teal-500/15 dark:to-emerald-500/10" : "border-slate-100 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/60"}`}
    >
      <input type="radio" name="wallet-provider" value={provider} checked={checked} onChange={onSelect} className="h-4 w-4 shrink-0 accent-teal-600" />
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
    <form onSubmit={apply} className={`space-y-3 ${CARD}`}>
      <label htmlFor="promo-code" className="flex items-center gap-3 text-base font-bold text-slate-900 dark:text-white">
        <span aria-hidden className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-600 text-white shadow-sm">
          <Ticket className="h-5 w-5" />
        </span>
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
          className="min-h-12 min-w-0 flex-1 rounded-2xl border-2 border-slate-100 bg-slate-50 px-3 font-mono text-base uppercase text-slate-900 placeholder:font-sans placeholder:normal-case focus:border-amber-400 focus:bg-white focus:outline-none focus:ring-4 focus:ring-amber-500/15 dark:border-slate-800 dark:bg-slate-950 dark:text-white"
        />
        <button
          type="submit"
          disabled={busy || code.length < 3}
          className="flex min-h-12 shrink-0 items-center gap-1.5 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 px-4 text-sm font-bold text-amber-950 shadow-sm transition-transform active:scale-95 disabled:opacity-50"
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
        className="flex min-h-16 items-center gap-3 rounded-2xl border-2 border-slate-100 bg-slate-50 px-3 py-2 transition-colors hover:border-[#229ED9] active:scale-[0.99] dark:border-slate-800 dark:bg-slate-800/60"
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
    <section className={CARD}>
      <SectionTitle icon={HistoryIcon} tone="bg-gradient-to-br from-sky-500 to-blue-600">{labels.history}</SectionTitle>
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
