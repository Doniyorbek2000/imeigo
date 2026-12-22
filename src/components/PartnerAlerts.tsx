"use client";

import { useState } from "react";
import { BellRing, Send, CheckCircle2 } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { formatDateTime } from "@/lib/i18n";
import type { StoreAlert } from "@/lib/partner-alerts";

type Props = {
  alerts: StoreAlert[];
  telegramLinked: boolean;
  telegramAvailable: boolean;
};

const CHANNEL_LABEL: Record<string, string> = { WEB: "Web", TELEGRAM: "Telegram", PARTNER_API: "B2B API" };

/** Recent buyer checks of this store's active installment phones, plus the Telegram alert hookup. */
export function PartnerAlerts({ alerts, telegramLinked, telegramAvailable }: Props) {
  const { t, locale } = useApp();
  const p = t.partnerPage;
  const [linkError, setLinkError] = useState<string | null>(null);
  const [linking, setLinking] = useState(false);

  const handleConnect = async () => {
    setLinkError(null);
    setLinking(true);
    // Open the tab inside the click: Safari/Firefox block window.open after an await.
    const tab = window.open("", "_blank");
    try {
      const res = await fetch("/api/partner/telegram-link", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) {
        tab?.close();
        setLinkError(p.telegramUnavailable);
        return;
      }
      if (tab) {
        tab.opener = null;
        tab.location.href = data.url;
      } else {
        window.location.href = data.url;
      }
    } catch {
      tab?.close();
      setLinkError(t.auth.errGeneric);
    } finally {
      setLinking(false);
    }
  };

  return (
    <section
      aria-labelledby="alerts-heading"
      className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 sm:mt-6 sm:p-6 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex max-w-xl items-start gap-2.5">
          <span
            aria-hidden
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400"
          >
            <BellRing className="h-5 w-5" />
          </span>
          <div>
            <h2 id="alerts-heading" className="text-base font-semibold text-slate-900 dark:text-white">
              {p.alertsTitle}
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">{p.alertsHint}</p>
          </div>
        </div>
        {telegramLinked ? (
          <span className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-emerald-100 px-3 text-xs font-semibold text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4" aria-hidden />
            {p.telegramConnected}
          </span>
        ) : (
          telegramAvailable && (
            <button
              type="button"
              onClick={() => void handleConnect()}
              disabled={linking}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white transition-colors duration-150 hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-60"
            >
              <Send className="h-4 w-4" aria-hidden />
              {p.telegramConnect}
            </button>
          )
        )}
      </div>
      {linkError && <p role="alert" className="mt-2 text-xs font-semibold text-rose-600 dark:text-rose-400">{linkError}</p>}

      {alerts.length === 0 ? (
        <p className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:bg-slate-950 dark:text-slate-400">{p.alertsEmpty}</p>
      ) : (
        <ul className="mt-2 divide-y divide-slate-200 dark:divide-slate-800">
          {alerts.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  {a.model || "-"}
                  {a.contractNumber ? (
                    <span className="font-normal text-slate-600 dark:text-slate-400"> · {a.contractNumber}</span>
                  ) : null}
                </p>
                <p className="font-mono text-[13px] font-medium tabular-nums text-slate-600 dark:text-slate-400">{a.imei}</p>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                <time dateTime={a.checkedAt} className="tabular-nums">
                  {formatDateTime(a.checkedAt, locale)}
                </time>
                <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-1 font-semibold text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                  {CHANNEL_LABEL[a.channel] ?? a.channel}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
