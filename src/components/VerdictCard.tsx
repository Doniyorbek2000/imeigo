"use client";

import React, { useEffect, useState } from "react";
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
  Smartphone,
  Store,
  type LucideIcon,
} from "lucide-react";
import { useApp } from "./AppProvider";
import { VERDICT_VIEW } from "./RecentChecks";
import { ShieldBadge } from "./app/ShieldBadge";
import { deviceName } from "@/lib/device-name";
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

type Look = { Icon: LucideIcon; border: string; badge: string; advice: string };

const CAUTION = "border-amber-300 bg-amber-100 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200";
// A tip, not a warning: the kit's soft amber card with a lightbulb.
const NEUTRAL = "border-amber-200 bg-gradient-to-br from-amber-50 to-orange-50 text-amber-950 dark:border-amber-500/20 dark:from-amber-500/10 dark:to-orange-500/10 dark:text-amber-100";

// Never colour alone: every verdict also has its own icon and title.
const LOOK: Record<RiskVerdict, Look> = {
  NOT_FOUND: {
    Icon: SearchX,
    border: "border-slate-300 dark:border-slate-700",
    badge: "bg-slate-600 text-white",
    advice: CAUTION,
  },
  CLEAN: {
    Icon: ShieldCheck,
    border: "border-emerald-200 dark:border-emerald-500/30",
    badge: "bg-emerald-700 text-white",
    advice: NEUTRAL,
  },
  PAID_OFF: {
    Icon: BadgeCheck,
    border: "border-blue-200 dark:border-blue-500/40",
    badge: "bg-blue-600 text-white",
    advice: NEUTRAL,
  },
  INSTALLMENT: {
    Icon: Hourglass,
    border: "border-amber-300 dark:border-amber-500/40",
    badge: "bg-amber-700 text-white",
    advice: CAUTION,
  },
  OVERDUE: {
    Icon: Clock,
    border: "border-amber-400 dark:border-amber-500/60",
    badge: "bg-amber-800 text-white",
    advice: CAUTION,
  },
  DANGER: {
    Icon: ShieldAlert,
    border: "border-rose-300 dark:border-rose-500/50",
    badge: "bg-rose-600 text-white",
    advice: "border-rose-300 bg-rose-100 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/20 dark:text-rose-100",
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

type DevicePhoto = { url: string; sourceUrl: string; credit: string };

/** The Wikimedia photo of the TAC's exact model, fetched after the verdict shows; null while loading or when there is none. */
function useDevicePhoto(tac: string, recognized: boolean): DevicePhoto | null {
  const [photo, setPhoto] = useState<DevicePhoto | null>(null);
  useEffect(() => {
    setPhoto(null);
    if (!recognized || !/^\d{8}$/.test(tac)) return;
    const controller = new AbortController();
    fetch(`/api/device-photo?tac=${tac}`, { signal: controller.signal })
      .then((res) => (res.ok ? (res.json() as Promise<{ photo: DevicePhoto | null }>) : { photo: null }))
      .then((data) => setPhoto(data.photo))
      .catch(() => undefined); // no photo: the drawn phone stays
    return () => controller.abort();
  }, [tac, recognized]);
  return photo;
}

/** The model's photo when Wikimedia has one, else a generic phone that claims no more than the TAC does. */
function PhonePicture({ photo }: { photo: DevicePhoto | null }) {
  const [isBroken, setIsBroken] = useState(false);
  const box =
    "flex w-20 shrink-0 items-center justify-center self-stretch sm:w-32 overflow-hidden rounded-[1.25rem] bg-gradient-to-br from-teal-50 to-white shadow-inner max-[359px]:hidden dark:from-slate-800 dark:to-slate-900";
  if (photo && !isBroken) {
    return (
      <span aria-hidden="true" className={`${box} bg-white p-1.5 dark:bg-white`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- remote Wikimedia thumbnail, already sized */}
        <img src={photo.url} alt="" referrerPolicy="no-referrer" onError={() => setIsBroken(true)} className="max-h-36 w-full object-contain sm:max-h-44" />
      </span>
    );
  }
  return (
    <span aria-hidden="true" className={box}>
      <span className="relative h-24 w-12 rounded-xl border-[3px] border-slate-800 bg-gradient-to-br from-teal-200 via-teal-500 to-teal-900 shadow-lg dark:border-slate-600">
        <span className="absolute left-1/2 top-1 h-1 w-3 -translate-x-1/2 rounded-full bg-slate-900" />
        <span className="absolute inset-x-1 bottom-2 top-6 rounded-lg bg-[radial-gradient(80%_60%_at_70%_70%,rgba(167,243,208,0.6),transparent)]" />
      </span>
    </span>
  );
}

const TILE = "flex items-center gap-3 rounded-[1.5rem] border border-slate-200/80 bg-white p-3 shadow-[0_8px_24px_-16px_rgba(15,23,42,0.3)] dark:border-slate-800 dark:bg-slate-900";
const TILE_ICON = "flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-teal-50 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300";

/** One fact as a small card: round icon, label, value. */
function FactTile({ Icon, label, tone, children }: { Icon: LucideIcon; label: string; tone: string; children: React.ReactNode }) {
  return (
    // Narrow phones (360px): icon above the text, so the value keeps one line.
    <div className={`${TILE} max-[399px]:flex-col max-[399px]:items-start max-[399px]:gap-2`}>
      <span aria-hidden="true" className={TILE_ICON}>
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0">
        <dt className="text-xs font-semibold text-slate-700 dark:text-slate-300">{label}</dt>
        <dd className={`mt-0.5 text-base font-bold leading-tight ${tone}`}>{children}</dd>
      </div>
    </div>
  );
}

type RowProps = { Icon: LucideIcon; label: string; tone?: string; children: React.ReactNode };

export function InfoRow({ Icon, label, tone = "text-slate-900 dark:text-white", children }: RowProps) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-slate-200 py-3 last:border-b-0 dark:border-slate-800">
      <dt className="flex shrink-0 items-center gap-2.5 text-sm text-slate-600 dark:text-slate-400">
        <Icon aria-hidden="true" className="h-[18px] w-[18px] text-teal-600 dark:text-teal-400" />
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
  const { Icon, border, badge, advice } = LOOK[verdict];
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

  // The green check shield only where the answer is calm; other verdicts show their own icon.
  const isCalm = verdict === "CLEAN" || verdict === "PAID_OFF";
  const hasExtras = result.historyCount > 0 || Boolean(record) || Boolean(result.matchedSerial);
  // A scanned label has two IMEIs of one phone; the first one's TAC names the model.
  const photo = useDevicePhoto(result.device.tac, result.device.recognized);

  return (
    <div className="space-y-3">
      <section className={`relative flex gap-3 overflow-hidden rounded-[1.75rem] border bg-gradient-to-r from-white via-white to-teal-50 p-3 shadow-[0_14px_34px_-18px_rgba(15,118,110,0.45)] dark:from-slate-900 dark:via-slate-900 dark:to-teal-950 ${border}`}>
        <PhonePicture key={photo?.url ?? "drawn"} photo={photo} />
        <div className="min-w-0 flex-1 space-y-3 py-1 min-[400px]:pr-20">
          {name && <p className="text-lg font-bold leading-tight text-slate-900 dark:text-white">{name}</p>}
          {imeis.map((item, i) => (
            <div key={item.imei}>
              <div className="flex items-center justify-between gap-2">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white/80 px-2.5 py-1 dark:border-slate-700 dark:bg-slate-800">
                    <Smartphone aria-hidden="true" className="h-3.5 w-3.5" />
                    {scanned ? `IMEI ${i + 1}` : r.imeiNumber}
                  </span>
                  {scanned && (
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${VERDICT_VIEW[item.verdict].pill}`}>
                      {t.home.verdicts[VERDICT_VIEW[item.verdict].index]?.title}
                    </span>
                  )}
                </p>
                <CopyImei imei={item.imei} />
              </div>
              <ImeiDigits imei={item.imei} />
            </div>
          ))}
          <h2
            id="verdict-title"
            ref={headingRef}
            tabIndex={-1}
            className={`inline-flex items-center gap-2 rounded-full py-1.5 pl-1.5 pr-4 text-sm font-bold leading-tight outline-none ${VERDICT_VIEW[verdict].pill}`}
          >
            <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${badge}`}>
              <Icon aria-hidden="true" className="h-4 w-4" />
            </span>
            {copy.title}
          </h2>
          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">{copy.desc}</p>
        </div>
        {isCalm ? (
          <ShieldBadge className="pointer-events-none absolute -right-2 top-3 hidden h-24 w-24 drop-shadow-[0_8px_14px_rgba(15,118,110,0.4)] min-[400px]:block" />
        ) : (
          <span aria-hidden="true" className={`pointer-events-none absolute right-3 top-4 hidden h-16 w-16 items-center justify-center rounded-3xl shadow-lg min-[400px]:flex ${badge}`}>
            <Icon className="h-8 w-8" />
          </span>
        )}
      </section>
      {photo && (
        // CC BY / BY-SA require author, licence and source next to the photo.
        <p className="-mt-1.5 px-3 text-[10px] leading-snug text-slate-500 dark:text-slate-400">
          {r.photoCredit}:{" "}
          <a href={photo.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
            {photo.credit ? `${photo.credit}, ` : ""}Wikimedia Commons
          </a>
        </p>
      )}

      <dl className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <FactTile Icon={Hourglass} label={r.summaryCredit} tone={credit.tone}>{credit.text}</FactTile>
          <FactTile Icon={verdict === "DANGER" ? ShieldAlert : ShieldCheck} label={r.summaryTheft} tone={theft.tone}>{theft.text}</FactTile>
        </div>
        <div className={`${TILE} flex-wrap`}>
          <span aria-hidden="true" className={TILE_ICON}>
            <CalendarClock className="h-5 w-5" />
          </span>
          {/* min width: the date keeps one line and the pill wraps below it instead. */}
          <div className="min-w-[9.5rem] flex-1">
            <dt className="text-xs font-semibold text-slate-700 dark:text-slate-300">{r.checkedAt}</dt>
            <dd className="mt-0.5 text-lg font-bold leading-tight text-slate-900 dark:text-white">
              <time dateTime={result.checkedAt} className="tabular-nums">
                {new Date(result.checkedAt).toLocaleString("ru-RU", { dateStyle: "short", timeStyle: "short" })}
              </time>
            </dd>
          </div>
          <p className="inline-flex items-center gap-2 rounded-full bg-emerald-50 py-1.5 pl-1.5 pr-3 text-xs font-medium leading-tight text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-200">
            <span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
              <Check className="h-3.5 w-3.5" />
            </span>
            {r.checkedOk}
          </p>
        </div>
        {hasExtras && (
          <div className="rounded-[1.5rem] border border-slate-200/80 bg-white px-4 shadow-[0_8px_24px_-16px_rgba(15,23,42,0.3)] dark:border-slate-800 dark:bg-slate-900">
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
          </div>
        )}
      </dl>

      <div className={`flex items-start gap-3 rounded-[1.5rem] border p-4 ${advice}`}>
        <AdviceIcon aria-hidden="true" className={`mt-0.5 h-7 w-7 shrink-0 ${advice === NEUTRAL ? "fill-amber-300 text-amber-600" : ""}`} />
        <div>
          <p className="text-lg font-bold leading-snug">{isNotFound ? r.notFoundWarningTitle : r.adviceTitle}</p>
          <p className="mt-0.5 text-sm leading-relaxed">{copy.advice}</p>
        </div>
      </div>
    </div>
  );
}
