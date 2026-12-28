"use client";

import { Fragment, useEffect, useState } from "react";
import { CalendarClock, ChevronDown, Lock, Phone, Wallet } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { ClickLogo, PaymeLogo } from "@/components/app/PaymentLogos";
import type { BuyerInstallment } from "@/lib/telegram/mdm-client";
import { CARD, TILE, TONE } from "./styles";

const POLL_MS = 4_000;
const POLL_TRIES = 4;

const som = (n: number) => `${n.toLocaleString("ru-RU").replace(/,/g, " ")} so'm`;
const day = (iso: string) => new Date(iso).toLocaleDateString("ru-RU", { timeZone: "Asia/Tashkent" });

/**
 * "Mening nasiyalarim": phones the signed-in buyer is paying off in a store (NasiyaGuard). Shows the debt left,
 * the next sum and its date, and pays it to the store's own Payme / Click. Renders nothing for people without one.
 */
export function InstallmentsPanel() {
  const { t } = useApp();
  const m = t.myPhones.installments;
  const [items, setItems] = useState<BuyerInstallment[]>([]);

  // Paying happens on Payme / Click (another page, or the phone's browser from the app): on return the debt is asked
  // for a few times, because the gateway tells the store a little later. A failed request keeps what is shown.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let runNo = 0; // only the newest run goes on; leaving the page ends it
    const load = async (triesLeft: number, mine: number) => {
      try {
        const res = await fetch("/api/my-installments", { cache: "no-store" });
        if (res.ok) setItems(((await res.json()) as { installments?: BuyerInstallment[] }).installments ?? []);
      } catch {
        // Offline: the next try or return to the page loads it.
      }
      if (triesLeft > 0 && mine === runNo) timer = setTimeout(() => void load(triesLeft - 1, mine), POLL_MS);
    };
    const start = (tries: number) => {
      clearTimeout(timer);
      void load(tries, ++runNo);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") start(POLL_TRIES);
    };
    const isBackFromPayment = new URLSearchParams(window.location.search).has("paid");
    if (isBackFromPayment) window.history.replaceState(null, "", window.location.pathname);
    start(isBackFromPayment ? POLL_TRIES : 0);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      runNo++;
      clearTimeout(timer);
    };
  }, []);

  if (items.length === 0) return null;
  return (
    <section aria-labelledby="installments-title" className="space-y-3">
      <h2 id="installments-title" className="flex items-center gap-3 font-display text-lg font-extrabold text-slate-900 dark:text-white">
        <span aria-hidden className={`${TILE} ${TONE.amber}`}>
          <Wallet className="h-5 w-5" />
        </span>
        {m.title}
      </h2>
      <ul className="space-y-3">
        {items.map((it) => (
          <InstallmentCard key={it.id} it={it} />
        ))}
      </ul>
    </section>
  );
}

function InstallmentCard({ it }: { it: BuyerInstallment }) {
  const { t } = useApp();
  const m = t.myPhones.installments;
  const isPaidOff = it.status === "PAID_OFF" || it.remaining === 0;
  const hasOnline = Boolean(it.pay.payme || it.pay.click);
  const percent = it.totalDebt > 0 ? Math.round((it.paidAmount / it.totalDebt) * 100) : 100;

  return (
    <li className={`flex flex-col gap-3 p-4 sm:p-5 ${CARD}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate font-display text-base font-extrabold text-slate-900 dark:text-white">{it.model}</h3>
          <p className="truncate text-xs text-slate-600 dark:text-slate-400">
            {m.store}: {it.storeName}
          </p>
        </div>
        {isPaidOff && (
          <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-300">
            {m.paidOff}
          </span>
        )}
      </div>

      <div>
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-xs text-slate-600 dark:text-slate-400">{m.remaining}</span>
          <span className="font-display text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">{som(it.remaining)}</span>
        </div>
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          aria-label={`${m.paid}: ${percent}%`}
          className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
        >
          <div className="h-full rounded-full bg-gradient-to-r from-teal-600 to-emerald-400" style={{ width: `${percent}%` }} />
        </div>
        <p className="mt-1.5 text-xs tabular-nums text-slate-600 dark:text-slate-400">
          {m.paid}: {som(it.paidAmount)} / {som(it.totalDebt)}
        </p>
      </div>

      <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1.5 text-xs text-slate-600 dark:text-slate-400">
        {[
          [m.soldAt, day(it.soldAt)],
          [m.price, som(it.price)],
          [m.downPayment, som(it.downPayment)],
        ].map(([label, value]) => (
          <Fragment key={label}>
            <dt>{label}</dt>
            <dd className="text-right font-semibold tabular-nums text-slate-900 dark:text-slate-100">{value}</dd>
          </Fragment>
        ))}
      </dl>

      {it.status === "LOCKED" && (
        <p role="alert" className="flex items-start gap-2 rounded-xl bg-rose-100 px-3 py-2 text-xs font-semibold text-rose-900 dark:bg-rose-500/15 dark:text-rose-300">
          <Lock aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {m.locked}
        </p>
      )}

      {it.next && !isPaidOff && (
        <div
          className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm ${
            it.next.overdue ? "bg-rose-50 text-rose-900 dark:bg-rose-950/40 dark:text-rose-200" : "bg-slate-50 text-slate-800 dark:bg-slate-800/60 dark:text-slate-200"
          }`}
        >
          <span className="flex items-center gap-1.5">
            <CalendarClock aria-hidden className="h-4 w-4" />
            {it.next.overdue ? m.overdue : m.next}: {day(it.next.dueDate)}
          </span>
          <span className="whitespace-nowrap font-semibold tabular-nums">{som(it.next.amount)}</span>
        </div>
      )}

      {!isPaidOff &&
        (hasOnline ? (
          <div className="space-y-1.5">
            <div className="grid grid-cols-2 gap-2">
              {it.pay.payme && <PayLink href={it.pay.payme} label={`${m.payWith}: Payme`} logo={<PaymeLogo />} />}
              {it.pay.click && <PayLink href={it.pay.click} label={`${m.payWith}: Click`} logo={<ClickLogo />} />}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">{m.paidBack}</p>
          </div>
        ) : (
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {m.noOnline}{" "}
            {it.storePhone && (
              <a href={`tel:${it.storePhone.replace(/[^\d+]/g, "")}`} className="inline-flex items-center gap-1 font-semibold text-teal-700 underline-offset-4 hover:underline dark:text-teal-300">
                <Phone aria-hidden className="h-3.5 w-3.5" />
                {it.storePhone}
              </a>
            )}
          </p>
        ))}

      {it.schedule.length > 0 && (
        <details className="group text-xs text-slate-600 dark:text-slate-400">
          <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 font-semibold text-slate-700 dark:text-slate-300 [&::-webkit-details-marker]:hidden">
            <ChevronDown aria-hidden className="h-4 w-4 transition-transform group-open:rotate-180" />
            {m.schedule}
          </summary>
          <ol className="divide-y divide-slate-100 dark:divide-slate-800">
            {it.schedule.map((s, i) => (
              <li key={i} className="grid grid-cols-[1fr_auto_6.5rem] items-center gap-3 py-1.5">
                <span className="tabular-nums">{day(s.dueDate)}</span>
                <span className="whitespace-nowrap text-right tabular-nums">{som(s.amount)}</span>
                <span
                  className={`text-right font-semibold ${
                    s.status === "PAID" ? "text-emerald-700 dark:text-emerald-300" : s.status === "OVERDUE" ? "text-rose-700 dark:text-rose-300" : ""
                  }`}
                >
                  {s.status === "PAID" ? (
                    <>
                      {m.paid}
                      {s.paidAt && <span className="block font-normal tabular-nums">{day(s.paidAt)}</span>}
                    </>
                  ) : s.status === "OVERDUE" ? m.overdue : "—"}
                </span>
              </li>
            ))}
          </ol>
        </details>
      )}
    </li>
  );
}

function PayLink({ href, label, logo }: { href: string; label: string; logo: React.ReactNode }) {
  return (
    <a
      href={href}
      aria-label={label}
      className="flex min-h-12 items-center justify-center rounded-2xl border border-slate-200 bg-white px-3 transition hover:border-teal-400 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 dark:border-slate-700"
    >
      {logo}
    </a>
  );
}
