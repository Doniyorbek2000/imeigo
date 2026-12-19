"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BellOff, CheckCircle2, Clock, HandHeart, Loader2, Phone, Send, XCircle } from "lucide-react";
import { useApp } from "../AppProvider";
import { TELEGRAM_BOT_URL } from "@/lib/app-links";
import type { StoredFoundReport } from "@/lib/found";
import type { OwnedPhoneView } from "@/lib/owner";
import { AppScreenHeader } from "./AppScreenHeader";

type State = "loading" | "guest" | { phones: OwnedPhoneView[]; found: StoredFoundReport[] };
type ReportState = "PENDING" | "PUBLISHED" | "REJECTED";

const REPORT_VIEW: Record<ReportState, { icon: typeof Clock; tone: string }> = {
  PENDING: { icon: Clock, tone: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300" },
  PUBLISHED: { icon: CheckCircle2, tone: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300" },
  REJECTED: { icon: XCircle, tone: "bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300" },
};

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
    <div className="mx-auto max-w-md space-y-4 px-4 py-4 standalone:pt-[calc(env(safe-area-inset-top)+1rem)] sm:py-8">
      <AppScreenHeader title={n.title} backHref="/" />

      {state === "loading" ? (
        <div role="status" aria-busy="true" className="flex h-32 items-center justify-center">
          <Loader2 aria-hidden className="h-6 w-6 animate-spin text-blue-700" />
        </div>
      ) : items.length > 0 || found.length > 0 ? (
        <ul className="space-y-2.5">
          {found.map((f) => (
            <li key={f.id} className="flex items-start gap-3 rounded-2xl border border-violet-200 bg-violet-50 p-3.5 dark:border-violet-500/30 dark:bg-violet-500/10">
              <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white">
                <HandHeart className="h-5 w-5" />
              </span>
              <span className="min-w-0 text-sm">
                <span className="block font-bold text-slate-900 dark:text-white">{n.foundTitle}</span>
                <span className="mt-0.5 block text-xs text-slate-700 dark:text-slate-300">
                  {f.finderName}
                  {f.imei && (
                    <>
                      {" "}
                      · <span className="font-mono">{f.imei}</span>
                    </>
                  )}
                </span>
                {f.message && <span className="mt-1 block text-xs text-slate-700 dark:text-slate-300">{f.message}</span>}
                {f.finderPhone && (
                  <a
                    href={`tel:${f.finderPhone.replace(/[^\d+]/g, "")}`}
                    className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-full bg-violet-700 px-4 text-sm font-bold text-white active:bg-violet-800"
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
                <Link
                  href="/my-phones"
                  className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 active:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:active:bg-slate-800"
                >
                  <span aria-hidden className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${view.tone}`}>
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-slate-900 dark:text-white">{n.report[p.reportState as ReportState]}</span>
                    <span className="mt-0.5 block truncate text-xs text-slate-600 dark:text-slate-400">
                      {p.label || p.holderName || [p.brand, p.model].filter(Boolean).join(" ") || "IMEI"}
                      {p.imei && (
                        <>
                          {" "}
                          · <span className="font-mono">{p.imei}</span>
                        </>
                      )}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="flex flex-col items-center rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center dark:border-slate-700 dark:bg-slate-900">
          <span aria-hidden className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">
            <BellOff className="h-7 w-7" />
          </span>
          <p className="mt-4 font-bold text-slate-900 dark:text-white">{state === "guest" ? n.guest : n.empty}</p>
          {state !== "guest" && <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{n.emptyHint}</p>}
          {state === "guest" ? (
            <Link href="/login" className="mt-5 inline-flex min-h-11 items-center rounded-full bg-blue-700 px-5 text-sm font-bold text-white active:bg-blue-800">
              {t.app.profile.loginBtn}
            </Link>
          ) : (
            <a
              href={TELEGRAM_BOT_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-full bg-blue-700 px-5 text-sm font-bold text-white active:bg-blue-800"
            >
              <Send aria-hidden className="h-4 w-4" />
              {n.telegramCta}
            </a>
          )}
        </div>
      )}
    </div>
  );
}
