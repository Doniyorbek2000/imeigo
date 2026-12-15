"use client";

import React from "react";
import {
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Info,
  CheckSquare,
  Square,
  Building2,
  Calendar,
  Phone,
  FileText,
  Scale,
  Cpu,
  RotateCcw,
  BadgeCheck,
  Share2,
  ArrowRight,
  Clock,
  Store,
  SearchX,
  UserCheck,
} from "lucide-react";
import { useApp } from "./AppProvider";
import { DisputeForm } from "./DisputeForm";
import type { ImeiLookupResponse, RiskVerdict } from "@/lib/imei-service";
import type { Dictionary } from "@/lib/i18n";

/** Badge, title and description for a verdict, in the current language. */
export function verdictCopy(r: Dictionary["result"], v: RiskVerdict): { badge: string; title: string; desc: string } {
  switch (v) {
    case "NOT_FOUND":
      return { badge: r.notFoundBadge, title: r.notFoundTitle, desc: r.notFoundDesc };
    case "CLEAN":
      return { badge: r.cleanBadge, title: r.cleanTitle, desc: r.cleanDesc };
    case "PAID_OFF":
      return { badge: r.paidOffBadge, title: r.paidOffTitle, desc: r.paidOffDesc };
    case "INSTALLMENT":
      return { badge: r.installmentBadge, title: r.installmentTitle, desc: r.installmentDesc };
    case "OVERDUE":
      return { badge: r.overdueBadge, title: r.overdueTitle, desc: r.overdueDesc };
    case "DANGER":
      return { badge: r.dangerBadge, title: r.dangerTitle, desc: r.dangerDesc };
  }
}

/** Returns a dialable tel: href when the text looks like a phone number, else null. */
function telHref(contact: string): string | null {
  const digits = contact.replace(/[^\d+]/g, "");
  return digits.replace(/\D/g, "").length >= 7 ? `tel:${digits}` : null;
}

// Kit status pills: soft container + dark text + icon, never colour alone.
const VERDICT_PILL: Record<RiskVerdict, string> = {
  NOT_FOUND: "bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-200",
  CLEAN: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300",
  PAID_OFF: "bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300",
  INSTALLMENT: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
  OVERDUE: "bg-amber-200 text-amber-900 dark:bg-amber-500/25 dark:text-amber-200",
  DANGER: "bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300",
};

const VERDICT_CARD: Record<RiskVerdict, string> = {
  NOT_FOUND: "border-slate-300 dark:border-slate-600",
  CLEAN: "border-emerald-200 dark:border-emerald-500/30",
  PAID_OFF: "border-blue-200 dark:border-blue-500/30",
  INSTALLMENT: "border-amber-300 dark:border-amber-500/40",
  OVERDUE: "border-amber-400 dark:border-amber-500/60",
  DANGER: "border-rose-300 dark:border-rose-500/40",
};

const VERDICT_ICON: Record<RiskVerdict, typeof CheckCircle2> = {
  NOT_FOUND: SearchX,
  CLEAN: CheckCircle2,
  PAID_OFF: BadgeCheck,
  INSTALLMENT: AlertTriangle,
  OVERDUE: Clock,
  DANGER: ShieldAlert,
};

const CARD = "rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900";
const CARD_TITLE = "flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white";
const ROW = "flex items-center justify-between gap-3 border-b border-slate-200 py-2.5 last:border-b-0 dark:border-slate-800";
const ROW_LABEL = "flex shrink-0 items-center gap-1.5 text-sm text-slate-600 dark:text-slate-400";
const ROW_VALUE = "min-w-0 text-right text-sm font-semibold text-slate-900 dark:text-white";
const TONE = {
  ok: "text-emerald-700 dark:text-emerald-400",
  info: "text-blue-700 dark:text-blue-300",
  warn: "text-amber-700 dark:text-amber-300",
  bad: "text-rose-700 dark:text-rose-400",
} as const;
const TILE = "rounded-xl bg-slate-100 p-3 dark:bg-slate-800";
const TILE_LABEL = "text-xs text-slate-600 dark:text-slate-400";
const TILE_VALUE = "mt-0.5 text-sm font-semibold text-slate-900 dark:text-white";
const BTN_SECONDARY =
  "inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800";

type Props = {
  result: ImeiLookupResponse;
  scanned: Array<{ imei: string; verdict: RiskVerdict }> | null;
  isCopied: boolean;
  checkedItems: Record<string, boolean>;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  onShare: () => void;
  onReset: () => void;
  onToggleChecklist: (id: string) => void;
};

/** Kit screen 5 (Tekshiruv natijasi): status banner, info cards, actions, buyer checklist. */
export function ImeiResultView({ result, scanned, isCopied, checkedItems, headingRef, onShare, onReset, onToggleChecklist }: Props) {
  const { t } = useApp();
  const verdictBadge = (v: RiskVerdict) => verdictCopy(t.result, v).badge;
  const copy = verdictCopy(t.result, result.verdict);
  const VerdictIcon = VERDICT_ICON[result.verdict];
  const completedCount = t.checklistItems.filter((i) => checkedItems[i.id]).length;
  const record = result.activeRecord;

  return (
    <>
      {result.matchedSerial && (
        <div className="inline-flex flex-wrap items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-800 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-200">
          <BadgeCheck aria-hidden="true" className="h-4 w-4" />
          {t.result.matchedSerial}:
          <span className="font-mono">{result.matchedSerial}</span>
          <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
          <span className="font-mono">IMEI {result.luhn.normalized}</span>
        </div>
      )}

      {/* Status banner */}
      <div className={`rounded-2xl border bg-white p-4 sm:p-6 dark:bg-slate-900 ${VERDICT_CARD[result.verdict]}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold tracking-wide ${VERDICT_PILL[result.verdict]}`}>
            <VerdictIcon aria-hidden="true" className="h-4 w-4" />
            {verdictBadge(result.verdict)}
          </span>
          <span className="text-xs text-slate-600 dark:text-slate-400">
            {t.result.checkedAt}:{" "}
            <time dateTime={result.checkedAt} className="font-mono tabular-nums">
              {new Date(result.checkedAt).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" })}
            </time>
          </span>
        </div>

        <h2
          id="verdict-title"
          ref={headingRef}
          tabIndex={-1}
          className="mt-3 text-balance text-xl font-bold tracking-tight text-slate-900 outline-none sm:text-2xl dark:text-white"
        >
          {copy.title}
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{copy.desc}</p>

        {result.valid && <VerdictSummary result={result} r={t.result} />}

        {record && (
          <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            <BadgeCheck aria-hidden="true" className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            {record.sourceType === "MDM" ? t.result.sourceMdm : record.sourceType === "PARTNER" ? t.result.sourcePartner : t.result.sourceCommunity}
          </div>
        )}

        <div className="mt-4 border-t border-slate-200 pt-1 dark:border-slate-800">
          {scanned ? (
            <div>
              <div className="pt-2 text-xs font-semibold text-slate-600 dark:text-slate-400">{t.result.scannedImeis}:</div>
              <ul>
                {scanned.map((s, i) => (
                  <li key={s.imei} className={ROW}>
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">IMEI-{i + 1}</span>
                    <span className="flex flex-wrap items-center justify-end gap-2">
                      <span className="font-mono text-sm font-medium text-slate-900 dark:text-white">{s.imei}</span>
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${VERDICT_PILL[s.verdict]}`}>{verdictBadge(s.verdict)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className={ROW}>
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">{t.result.imeiNumber}</span>
              <span className="break-all font-mono text-sm font-medium text-slate-900 dark:text-white">{result.luhn.normalized}</span>
            </div>
          )}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {/* Device specs: kit list rows */}
        <div className={CARD}>
          <h3 className={CARD_TITLE}>
            <Cpu aria-hidden="true" className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            {t.result.deviceSpecs}
          </h3>
          <dl className="mt-2">
            {/* A brand guessed from the TAC prefix is not shown: a wrong model name looks worse than none. */}
            {result.device.recognized && (
              <>
                <div className={ROW}>
                  <dt className={ROW_LABEL}>{t.result.brand}</dt>
                  <dd className={ROW_VALUE}>{result.device.brand}</dd>
                </div>
                <div className={ROW}>
                  <dt className={ROW_LABEL}>{t.result.model}</dt>
                  <dd className={ROW_VALUE}>{result.device.model}</dd>
                </div>
              </>
            )}
            <div className={ROW}>
              <dt className={ROW_LABEL}>{t.result.tac}</dt>
              <dd className={`${ROW_VALUE} font-mono`}>{result.device.tac}</dd>
            </div>
            {result.device.recognized && (
              <div className={ROW}>
                <dt className={ROW_LABEL}>{t.result.os}</dt>
                <dd className={ROW_VALUE}>{result.device.os}</dd>
              </div>
            )}
            {result.device.releaseYear && (
              <div className={ROW}>
                <dt className={ROW_LABEL}>{t.result.releaseYear}</dt>
                <dd className={`${ROW_VALUE} tabular-nums`}>{result.device.releaseYear}</dd>
              </div>
            )}
            {result.device.network && (
              <div className={ROW}>
                <dt className={ROW_LABEL}>{t.result.network}</dt>
                <dd className={ROW_VALUE}>{result.device.network}</dd>
              </div>
            )}
          </dl>
          {!result.device.recognized && (
            <p className="mt-3 text-xs leading-5 text-slate-600 dark:text-slate-400">{t.result.modelUnknown}</p>
          )}
          {result.device.mdmRiskNote && (
            <p className="mt-3 rounded-xl bg-slate-100 p-3 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              <span className="font-semibold">{t.result.mdmNoteLabel}: </span>
              {result.device.mdmRiskNote}
            </p>
          )}
        </div>

        {/* Record details: kit tile grid */}
        <div className={CARD}>
          <h3 className={CARD_TITLE}>
            <FileText aria-hidden="true" className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            {t.result.recordDetails}
          </h3>

          {record ? (
            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className={`${TILE} col-span-2 sm:col-span-1`}>
                <div className={`${TILE_LABEL} flex items-center gap-1.5`}>
                  <Building2 aria-hidden="true" className="h-3.5 w-3.5" />
                  {t.result.storeName}
                </div>
                <div className={`${TILE_VALUE} wrap-break-word`}>
                  {record.storeName || (record.sourceType === "COMMUNITY" ? t.result.sourceCommunity : record.sourceType)}
                </div>
              </div>
              <div className={`${TILE} col-span-2 sm:col-span-1`}>
                <div className={`${TILE_LABEL} flex items-center gap-1.5`}>
                  <Calendar aria-hidden="true" className="h-3.5 w-3.5" />
                  {t.result.reportedDate}
                </div>
                <time dateTime={record.reportedDate} className={`${TILE_VALUE} block font-mono tabular-nums`}>
                  {record.reportedDate.slice(0, 10)}
                </time>
              </div>
              {record.contractNumber && (
                <div className={`${TILE} col-span-2`}>
                  <div className={TILE_LABEL}>{t.result.contractNumber}</div>
                  <div className={`${TILE_VALUE} break-all font-mono`}>{record.contractNumber}</div>
                </div>
              )}
              {record.contactInfo && (
                <div className={`${TILE} col-span-2`}>
                  <div className={`${TILE_LABEL} flex items-center gap-1.5`}>
                    <Phone aria-hidden="true" className="h-3.5 w-3.5" />
                    {t.result.contact}
                  </div>
                  {telHref(record.contactInfo) ? (
                    <a
                      href={telHref(record.contactInfo) ?? undefined}
                      aria-label={`${t.result.callStore}: ${record.contactInfo}`}
                      className="inline-flex min-h-11 items-center gap-1.5 font-mono text-sm font-semibold text-blue-700 underline decoration-blue-500/40 underline-offset-4 hover:text-blue-800 dark:text-blue-400"
                    >
                      {record.contactInfo}
                    </a>
                  ) : (
                    <div className={`${TILE_VALUE} font-mono`}>{record.contactInfo}</div>
                  )}
                </div>
              )}
              {record.description && (
                <div className={`${TILE} col-span-2 text-sm text-slate-700 dark:text-slate-300`}>
                  <div className={`${TILE_LABEL} mb-1 font-semibold`}>{t.result.notes}:</div>
                  {record.description}
                </div>
              )}
              <div className="col-span-2">
                <DisputeForm key={result.luhn.normalized} imei={result.luhn.normalized} />
              </div>
            </div>
          ) : (
            <div className="mt-3 space-y-2 text-sm">
              {result.verdict === "NOT_FOUND" ? (
                <div className="flex items-start gap-2 rounded-xl bg-slate-100 p-3 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  <SearchX aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <div className="font-mono font-semibold">{result.luhn.normalized}</div>
                    {t.result.notFoundNote}
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-2 rounded-xl bg-emerald-50 p-3 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">
                  <CheckCircle2 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <div className="font-mono font-semibold">{result.luhn.normalized}</div>
                    {t.result.noActiveRecord}
                  </div>
                </div>
              )}
              {result.ownerRegistered && (
                <div className="flex items-start gap-2 rounded-xl bg-blue-50 p-3 text-blue-800 dark:bg-blue-500/10 dark:text-blue-300">
                  <UserCheck aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                  {t.result.ownerRegistered}
                </div>
              )}
              {result.soldBy && (
                <div className="flex items-start gap-2 rounded-xl bg-emerald-50 p-3 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">
                  <Store aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
                  {t.result.soldByStore
                    .replace("{store}", result.soldBy.storeName)
                    .replace("{date}", new Date(result.soldBy.date).toLocaleDateString("ru-RU"))}
                </div>
              )}
              {result.paidOffHistoryCount > 0 && (
                <div className="flex items-start gap-2 rounded-xl bg-slate-100 p-3 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  <Info aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
                  {t.result.paidOffHistory.replace("{count}", String(result.paidOffHistoryCount))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Disclaimer: kit "Eslatma" note */}
      <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
        <Scale aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" />
        <p>
          <span className="font-semibold text-slate-900 dark:text-white">{t.hero.disclaimerTitle}: </span>
          {t.hero.disclaimerText}
        </p>
      </div>

      {/* Actions: kit primary + outline */}
      <div className="grid gap-2 sm:grid-cols-2">
        <button
          type="button"
          onClick={onReset}
          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 active:scale-[0.99]"
        >
          <RotateCcw aria-hidden="true" className="h-4 w-4" />
          {t.result.checkAnother}
        </button>
        <button type="button" onClick={onShare} className={BTN_SECONDARY}>
          <Share2 aria-hidden="true" className="h-4 w-4" />
          <span aria-live="polite">{isCopied ? t.result.copied : t.result.share}</span>
        </button>
      </div>

      {/* Buyer's anti-fraud checklist */}
      <div className={CARD}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white">{t.result.checklistTitle}</h3>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t.result.checklistSubtitle}</p>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold tabular-nums text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            {completedCount} / {t.checklistItems.length} {t.result.checklistProgress}
          </span>
        </div>

        <div
          role="progressbar"
          aria-label={t.result.checklistTitle}
          aria-valuemin={0}
          aria-valuemax={t.checklistItems.length}
          aria-valuenow={completedCount}
          className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
        >
          <div
            className="h-full w-full origin-left rounded-full bg-emerald-600 transition-transform duration-300 ease-out"
            style={{ transform: `scaleX(${completedCount / t.checklistItems.length})` }}
          />
        </div>

        <div className="mt-4 space-y-2">
          {t.checklistItems.map((item) => {
            const checked = Boolean(checkedItems[item.id]);
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={checked}
                onClick={() => onToggleChecklist(item.id)}
                className={`flex w-full items-start gap-3 rounded-xl border p-4 text-left transition-colors ${
                  checked
                    ? "border-emerald-200 bg-emerald-50 dark:border-emerald-500/30 dark:bg-emerald-500/10"
                    : "border-slate-200 bg-white hover:border-blue-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-500/50"
                }`}
              >
                {checked ? (
                  <CheckSquare aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Square aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-slate-400" />
                )}
                <div>
                  <div className={`text-sm font-semibold ${checked ? "text-emerald-900 line-through dark:text-emerald-200" : "text-slate-900 dark:text-white"}`}>
                    {item.title}
                  </div>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{item.detail}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}

/** Kit result checklist: one row per risk, each with a coloured word (never colour alone). */
function VerdictSummary({ result, r }: { result: ImeiLookupResponse; r: Dictionary["result"] }) {
  const v = result.verdict;
  // No data is not a clean bill: neutral grey instead of green.
  const none = v === "NOT_FOUND" ? "text-slate-600 dark:text-slate-300" : TONE.ok;
  const credit =
    v === "OVERDUE"
      ? { text: r.summaryOverdue, tone: TONE.warn, Icon: Clock }
      : v === "INSTALLMENT"
        ? { text: r.summaryActive, tone: TONE.warn, Icon: Clock }
        : result.paidOffHistoryCount > 0
          ? { text: r.summaryClosed, tone: TONE.info, Icon: BadgeCheck }
          : { text: r.summaryNone, tone: none, Icon: Clock };
  const theft = v === "DANGER" ? { text: r.summaryReported, tone: TONE.bad } : { text: r.summaryNone, tone: none };
  return (
    <dl className="mt-4 rounded-xl bg-slate-50 px-3 dark:bg-slate-800/50">
      <div className={ROW}>
        <dt className={ROW_LABEL}>
          <credit.Icon aria-hidden="true" className="h-4 w-4" />
          {r.summaryCredit}
        </dt>
        <dd className={`text-right text-sm font-semibold ${credit.tone}`}>{credit.text}</dd>
      </div>
      <div className={ROW}>
        <dt className={ROW_LABEL}>
          <ShieldAlert aria-hidden="true" className="h-4 w-4" />
          {r.summaryTheft}
        </dt>
        <dd className={`text-right text-sm font-semibold ${theft.tone}`}>{theft.text}</dd>
      </div>
      <div className={ROW}>
        <dt className={ROW_LABEL}>
          <FileText aria-hidden="true" className="h-4 w-4" />
          {r.summaryRecords}
        </dt>
        <dd className={`${ROW_VALUE} tabular-nums`}>{r.summaryTimes.replace("{count}", String(result.historyCount))}</dd>
      </div>
    </dl>
  );
}
