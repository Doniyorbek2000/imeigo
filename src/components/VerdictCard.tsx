"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  BadgeCheck,
  CalendarClock,
  Check,
  Clock,
  Copy,
  FileText,
  Hash,
  Hourglass,
  Lightbulb,
  SearchX,
  ShieldAlert,
  ShieldCheck,
  Store,
  type LucideIcon,
} from "lucide-react";
import { useApp } from "./AppProvider";
import { VERDICT_VIEW } from "./RecentChecks";
import { deviceName } from "@/lib/tac-db";
import type { ImeiLookupResponse, RiskVerdict } from "@/lib/imei-service";
import type { Dictionary } from "@/lib/i18n";

type VerdictText = { badge: string; title: string; desc: string; advice: string };

/** Share badge, title, one-line fact and what to do next for a verdict, in the current language. */
export function verdictCopy(r: Dictionary["result"], v: RiskVerdict): VerdictText {
  switch (v) {
    case "NOT_FOUND":
      return { badge: r.notFoundBadge, title: r.notFoundTitle, desc: r.notFoundDesc, advice: r.notFoundWarning };
    case "CLEAN":
      return { badge: r.cleanBadge, title: r.cleanTitle, desc: r.cleanDesc, advice: r.cleanAdvice };
    case "PAID_OFF":
      return { badge: r.paidOffBadge, title: r.paidOffTitle, desc: r.paidOffDesc, advice: r.paidOffAdvice };
    case "INSTALLMENT":
      return { badge: r.installmentBadge, title: r.installmentTitle, desc: r.installmentDesc, advice: r.installmentAdvice };
    case "OVERDUE":
      return { badge: r.overdueBadge, title: r.overdueTitle, desc: r.overdueDesc, advice: r.overdueAdvice };
    case "DANGER":
      return { badge: r.dangerBadge, title: r.dangerTitle, desc: r.dangerDesc, advice: r.dangerAdvice };
  }
}

type Look = { Icon: LucideIcon; border: string; band: string; badge: string; advice: string };

const CAUTION = "bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-200";
const NEUTRAL = "bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200";

// Never colour alone: every verdict also has its own icon and title.
const LOOK: Record<RiskVerdict, Look> = {
  NOT_FOUND: {
    Icon: SearchX,
    border: "border-slate-300 dark:border-slate-700",
    band: "bg-slate-200 dark:from-slate-700 dark:to-slate-800",
    badge: "bg-slate-600 text-white",
    advice: CAUTION,
  },
  CLEAN: {
    Icon: ShieldCheck,
    border: "border-emerald-200 dark:border-emerald-500/30",
    band: "bg-emerald-100 dark:from-emerald-500/30 dark:to-emerald-500/5",
    badge: "bg-emerald-700 text-white",
    advice: NEUTRAL,
  },
  PAID_OFF: {
    Icon: BadgeCheck,
    border: "border-blue-200 dark:border-blue-500/40",
    band: "bg-blue-100 dark:from-blue-500/40 dark:to-blue-500/10",
    badge: "bg-blue-600 text-white",
    advice: NEUTRAL,
  },
  INSTALLMENT: {
    Icon: Hourglass,
    border: "border-amber-300 dark:border-amber-500/40",
    band: "bg-amber-100 dark:from-amber-500/30 dark:to-amber-500/5",
    badge: "bg-amber-700 text-white",
    advice: CAUTION,
  },
  OVERDUE: {
    Icon: Clock,
    border: "border-amber-400 dark:border-amber-500/60",
    band: "bg-amber-200 dark:from-amber-500/40 dark:to-amber-500/15",
    badge: "bg-amber-800 text-white",
    advice: CAUTION,
  },
  DANGER: {
    Icon: ShieldAlert,
    border: "border-rose-300 dark:border-rose-500/50",
    band: "bg-rose-100 dark:from-rose-500/40 dark:to-rose-500/10",
    badge: "bg-rose-600 text-white",
    advice: "bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-100",
  },
};

const TONE = {
  none: "text-slate-600 dark:text-slate-300",
  ok: "text-emerald-700 dark:text-emerald-400",
  info: "text-blue-700 dark:text-blue-300",
  warn: "text-amber-700 dark:text-amber-300",
  bad: "text-rose-700 dark:text-rose-300",
} as const;

/** Model code, serial and check digit apart, to compare with the box. Gaps are margins: a copy keeps 15 plain digits. */
function ImeiDigits({ imei }: { imei: string }) {
  return (
    <span className="whitespace-nowrap font-mono text-base font-semibold text-slate-900 sm:text-lg dark:text-white">
      {imei.slice(0, 8)}
      <span className="mx-1.5">{imei.slice(8, 14)}</span>
      {imei.slice(14)}
    </span>
  );
}

function CopyImei({ imei }: { imei: string }) {
  const { t } = useApp();
  const [isCopied, setIsCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(imei);
      setIsCopied(true);
      window.setTimeout(() => setIsCopied(false), 2000);
    } catch {
      // clipboard blocked: the number stays on screen and can be selected
    }
  };
  return (
    <button
      type="button"
      onClick={() => void copy()}
      aria-label={`${t.result.copyImei}: ${imei}`}
      className="-my-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 active:bg-slate-200 dark:text-slate-400 dark:hover:bg-slate-800 dark:active:bg-slate-700"
    >
      {isCopied ? <Check aria-hidden="true" className={`h-5 w-5 ${TONE.ok}`} /> : <Copy aria-hidden="true" className="h-5 w-5" />}
      <span role="status" className="sr-only">{isCopied ? t.result.copiedImei : ""}</span>
    </button>
  );
}

/** A generic phone, never the checked model: the picture must not claim more than the TAC does. */
function PhonePicture() {
  return (
    <span
      aria-hidden="true"
      className="relative h-24 w-12 shrink-0 self-center rounded-xl border-[3px] border-slate-800 bg-gradient-to-br from-blue-300 via-blue-500 to-blue-900 max-[359px]:hidden dark:border-slate-600"
    >
      <span className="absolute left-1/2 top-1 h-1 w-3 -translate-x-1/2 rounded-full bg-slate-900" />
    </span>
  );
}

type RowProps = { Icon: LucideIcon; label: string; tone?: string; children: React.ReactNode };

export function InfoRow({ Icon, label, tone = "text-slate-900 dark:text-white", children }: RowProps) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-slate-200 py-3 last:border-b-0 dark:border-slate-800">
      <dt className="flex shrink-0 items-center gap-2.5 text-sm text-slate-600 dark:text-slate-400">
        <Icon aria-hidden="true" className="h-[18px] w-[18px] text-blue-600 dark:text-blue-400" />
        {label}
      </dt>
      <dd className={`min-w-0 text-balance text-right text-sm font-semibold wrap-break-word ${tone}`}>{children}</dd>
    </div>
  );
}

type Props = {
  result: ImeiLookupResponse;
  /** Both IMEIs of a scanned box label, each with its own verdict; null for a single check. */
  scanned: Array<{ imei: string; verdict: RiskVerdict }> | null;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
};

/** The answer: what was found, for which phone, what it means row by row, and what to do now. */
export function VerdictCard({ result, scanned, headingRef }: Props) {
  const { t } = useApp();
  const r = t.result;
  const { verdict, activeRecord: record } = result;
  const { Icon, border, band, badge, advice } = LOOK[verdict];
  const copy = verdictCopy(r, verdict);
  const name = deviceName(result.device);
  const imeis = scanned ?? [{ imei: result.luhn.normalized, verdict }];
  const isNotFound = verdict === "NOT_FOUND";
  const AdviceIcon = advice === NEUTRAL ? Lightbulb : AlertTriangle;

  // No data is not a clean bill: neutral grey instead of green.
  const none = { text: r.summaryNone, tone: isNotFound ? TONE.none : TONE.ok };
  const credit =
    verdict === "OVERDUE"
      ? { text: r.summaryOverdue, tone: TONE.warn }
      : verdict === "INSTALLMENT"
        ? { text: r.summaryActive, tone: TONE.warn }
        : result.paidOffHistoryCount > 0
          ? { text: r.summaryClosed, tone: TONE.info }
          : none;
  const theft = verdict === "DANGER" ? { text: record ? t.statusLabels[record.status] : r.summaryReported, tone: TONE.bad } : none;

  return (
    <div className={`overflow-hidden rounded-3xl border bg-white dark:bg-slate-900 ${border}`}>
      <div className={`flex items-center gap-4 p-5 sm:p-6 dark:bg-transparent dark:bg-gradient-to-br ${band}`}>
        <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${badge}`}>
          <Icon aria-hidden="true" className="h-7 w-7" />
        </span>
        <div className="min-w-0">
          <h2
            id="verdict-title"
            ref={headingRef}
            tabIndex={-1}
            className="text-balance text-xl font-bold leading-tight tracking-tight text-slate-900 outline-none sm:text-2xl dark:text-white"
          >
            {copy.title}
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-slate-700 dark:text-slate-200">{copy.desc}</p>
        </div>
      </div>

      <div className="px-5 sm:px-6">
        <div className="flex items-center gap-4 border-b border-slate-200 py-5 dark:border-slate-800">
          <PhonePicture />
          <div className="min-w-0 flex-1 space-y-3">
            {name && <p className="text-lg font-bold leading-tight text-slate-900 dark:text-white">{name}</p>}
            {imeis.map((item, i) => (
              <div key={item.imei} className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                    {scanned ? <span className="whitespace-nowrap">IMEI {i + 1}</span> : r.imeiNumber}
                    {scanned && (
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${VERDICT_VIEW[item.verdict].pill}`}>
                        {t.home.verdicts[VERDICT_VIEW[item.verdict].index]?.title}
                      </span>
                    )}
                  </p>
                  <ImeiDigits imei={item.imei} />
                </div>
                <CopyImei imei={item.imei} />
              </div>
            ))}
          </div>
        </div>

        <dl className="py-1">
          <InfoRow Icon={Hourglass} label={r.summaryCredit} tone={credit.tone}>{credit.text}</InfoRow>
          <InfoRow Icon={ShieldAlert} label={r.summaryTheft} tone={theft.tone}>{theft.text}</InfoRow>
          {result.historyCount > 0 && (
            <InfoRow Icon={FileText} label={r.summaryRecords}>{r.summaryTimes.replace("{count}", String(result.historyCount))}</InfoRow>
          )}
          {record && (
            <InfoRow Icon={Store} label={r.source}>
              {record.sourceType === "MDM" ? r.sourceMdm : record.sourceType === "PARTNER" ? r.sourcePartner : r.sourceCommunity}
            </InfoRow>
          )}
          {result.matchedSerial && (
            <InfoRow Icon={Hash} label={t.hero.modeSerial}>
              <span className="font-mono">{result.matchedSerial}</span>
            </InfoRow>
          )}
          <InfoRow Icon={CalendarClock} label={r.checkedAt}>
            <time dateTime={result.checkedAt} className="tabular-nums">
              {new Date(result.checkedAt).toLocaleString("ru-RU", { dateStyle: "short", timeStyle: "short" })}
            </time>
          </InfoRow>
        </dl>
      </div>

      <div className={`flex items-start gap-3 px-5 py-4 sm:px-6 ${advice}`}>
        <AdviceIcon aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />
        <div>
          <p className="text-base font-bold leading-snug">{isNotFound ? r.notFoundWarningTitle : r.adviceTitle}</p>
          <p className="mt-0.5 text-sm leading-relaxed">{copy.advice}</p>
        </div>
      </div>
    </div>
  );
}
