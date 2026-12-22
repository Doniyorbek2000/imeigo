"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BellOff, CheckCircle2, ChevronRight, Clock, HandHeart, LogIn, Loader2, Phone, Send, XCircle } from "lucide-react";
import { useApp } from "../AppProvider";
import { TELEGRAM_BOT_URL } from "@/lib/app-links";
import type { StoredFoundReport } from "@/lib/found";
import type { OwnedPhoneView } from "@/lib/owner";
import { AppScreenHeader } from "./AppScreenHeader";

type State = "loading" | "guest" | { phones: OwnedPhoneView[]; found: StoredFoundReport[] };
type ReportState = "PENDING" | "PUBLISHED" | "REJECTED";

const REPORT_VIEW: Record<ReportState, { icon: typeof Clock; tile: string; pill: string }> = {
  PENDING: {
    icon: Clock,
    tile: "bg-gradient-to-br from-amber-400 to-orange-600",
    pill: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
  },
  PUBLISHED: {
    icon: CheckCircle2,
    tile: "bg-gradient-to-br from-emerald-500 to-green-700",
    pill: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
  },
  REJECTED: {
    icon: XCircle,
    tile: "bg-gradient-to-br from-rose-500 to-rose-700",
    pill: "bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300",
  },
};

const ROW =
  "flex items-start gap-3 rounded-[1.5rem] border border-slate-200/80 bg-white p-3.5 shadow-[0_8px_24px_-16px_rgba(15,23,42,0.3)] dark:border-slate-800 dark:bg-slate-900";
const CTA =
  "mt-5 inline-flex min-h-12 items-center gap-2 rounded-2xl bg-gradient-to-r from-teal-700 via-teal-600 to-emerald-500 px-6 text-sm font-bold text-white shadow-[0_10px_24px_-12px_rgba(15,118,110,0.8)] transition-transform active:scale-95";

/** Status of the owner's theft/loss reports; instant alerts go through the Telegram bot. */
export function NotificationsScreen() {
  const { t } = useApp();
  const n = t.app.notifications;
  const [state, setState] = useState<State>("loading");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/my-phones", { cache: "no-store" });
        if (cancelled) return;
        if (!res.ok) return setState("guest");
        const data = (await res.json()) as { phones: OwnedPhoneView[]; found?: StoredFoundReport[] };
        setState({ phones: data.phones, found: data.found ?? [] });
      } catch {
        if (!cancelled) setState("guest");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const items = typeof state === "object" ? state.phones.filter((p) => p.reportState !== "NONE") : [];
  const found = typeof state === "object" ? state.found.filter((f) => f.status === "OPEN") : [];

  return (
    <div className="relative isolate mx-auto max-w-md space-y-4 px-4 pb-6 pt-4 standalone:pt-[calc(env(safe-area-inset-top)+1rem)] sm:py-8">
      {/* Mint glow behind the heading, as on the other app screens. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 -top-16 -z-10 h-80 bg-[radial-gradient(60%_55%_at_85%_10%,rgba(45,212,191,0.35),transparent_70%),radial-gradient(45%_40%_at_10%_30%,rgba(167,243,208,0.35),transparent_70%)] dark:opacity-40"
      />
      <AppScreenHeader title={n.title} backHref="/" />

      {state === "loading" ? (
        <div role="status" aria-busy="true" className="flex h-32 items-center justify-center">
          <Loader2 aria-hidden className="h-6 w-6 animate-spin text-teal-600" />
        </div>
      ) : items.length > 0 || found.length > 0 ? (
        <ul className="space-y-3">
          {found.map((f) => (
            <li key={f.id} className={`${ROW} border-violet-200 bg-gradient-to-br from-white to-violet-50 dark:border-violet-500/30 dark:from-slate-900 dark:to-violet-500/10`}>
              <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-purple-700 text-white shadow-md">
                <HandHeart className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1 text-sm">
                <span className="block text-[15px] font-bold text-slate-900 dark:text-white">{n.foundTitle}</span>
                <span className="mt-0.5 block text-xs text-slate-600 dark:text-slate-300">
                  {f.finderName}
                  {f.imei && (
                    <>
                      {" "}
                      · <span className="font-mono">{f.imei}</span>
                    </>
                  )}
                </span>
                {f.message && (
                  <span className="mt-2 block rounded-xl bg-white/80 px-3 py-2 text-xs leading-relaxed text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {f.message}
                  </span>
                )}
                {f.finderPhone && (
                  <a
                    href={`tel:${f.finderPhone.replace(/[^\d+]/g, "")}`}
                    className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-2xl bg-gradient-to-r from-violet-600 to-purple-700 px-4 text-sm font-bold text-white shadow-sm transition-transform active:scale-95"
                  >
                    <Phone aria-hidden className="h-4 w-4" />
                    {f.finderPhone}
                  </a>
                )}
              </span>
            </li>
          ))}
          {items.map((p) => {
            const view = REPORT_VIEW[p.reportState as ReportState];
            const Icon = view.icon;
            return (
              <li key={p.id}>
                <Link href="/my-phones" className={`${ROW} items-center transition-colors active:bg-slate-50 dark:active:bg-slate-800`}>
                  <span aria-hidden className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-md ${view.tile}`}>
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${view.pill}`}>{n.report[p.reportState as ReportState]}</span>
                    <span className="mt-1 block truncate text-sm font-semibold text-slate-900 dark:text-white">
                      {p.label || p.holderName || [p.brand, p.model].filter(Boolean).join(" ") || "IMEI"}
                    </span>
                    {p.imei && <span className="block truncate font-mono text-xs text-slate-500 dark:text-slate-400">IMEI: {p.imei}</span>}
                  </span>
                  <ChevronRight aria-hidden className="h-5 w-5 shrink-0 text-slate-400" />
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="flex flex-col items-center rounded-[1.75rem] border border-white bg-white/90 px-6 py-10 text-center shadow-[0_10px_30px_-12px_rgba(13,148,136,0.25)] dark:border-slate-800 dark:bg-slate-900/90">
          {/* Bell in soft teal rings. */}
          <span aria-hidden className="flex h-24 w-24 items-center justify-center rounded-full bg-teal-50 ring-8 ring-teal-50/60 dark:bg-teal-500/10 dark:ring-teal-500/5">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-teal-400 to-teal-700 text-white shadow-lg">
              <BellOff className="h-8 w-8" />
            </span>
          </span>
          <p className="mt-5 font-display text-lg font-extrabold text-slate-900 dark:text-white">{state === "guest" ? n.guest : n.empty}</p>
          {state !== "guest" && <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{n.emptyHint}</p>}
          {state === "guest" ? (
            <Link href="/login" className={CTA}>
              <LogIn aria-hidden className="h-4 w-4" />
              {t.app.profile.loginBtn}
            </Link>
          ) : (
            <a href={TELEGRAM_BOT_URL} target="_blank" rel="noopener noreferrer" className={CTA}>
              <Send aria-hidden className="h-4 w-4" />
              {n.telegramCta}
            </a>
          )}
        </div>
      )}
    </div>
  );
}
