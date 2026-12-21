"use client";

import React from "react";
import {
  Building2,
  Calendar,
  CalendarDays,
  Cpu,
  FileText,
  Hash,
  Info,
  Phone,
  RotateCcw,
  Scale,
  Share2,
  Signal,
  Smartphone,
  Store,
  UserCheck,
} from "lucide-react";
import { useApp } from "./AppProvider";
import { AppScreenHeader } from "./app/AppScreenHeader";
import { DisputeForm } from "./DisputeForm";
import { InfoRow, VerdictCard } from "./VerdictCard";
import type { ImeiLookupResponse, RiskVerdict } from "@/lib/imei-service";

/** Returns a dialable tel: href when the text looks like a phone number, else null. */
function telHref(contact: string): string | null {
  const digits = contact.replace(/[^\d+]/g, "");
  return digits.replace(/\D/g, "").length >= 7 ? `tel:${digits}` : null;
}

const CARD = "rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900";
const CARD_TITLE = "text-base font-bold text-slate-900 dark:text-white";
const NOTE = "flex items-start gap-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300";
const NOTE_ICON = "mt-0.5 h-[18px] w-[18px] shrink-0 text-blue-600 dark:text-blue-400";
const BTN = "inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold transition-colors";
const BTN_PRIMARY = `${BTN} bg-blue-600 text-white hover:bg-blue-700 active:scale-[0.99]`;
const BTN_SECONDARY = `${BTN} border border-slate-300 bg-white text-slate-900 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800`;

type Props = {
  result: ImeiLookupResponse;
  scanned: Array<{ imei: string; verdict: RiskVerdict }> | null;
  isCopied: boolean;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  onShare: () => void;
  /** Back to the form as it was (app header arrow). */
  onBack: () => void;
  /** Back to an empty form. */
  onReset: () => void;
};

/** Check result: the verdict card, then the store's record, the device and the legal note. */
export function ImeiResultView({ result, scanned, isCopied, headingRef, onShare, onBack, onReset }: Props) {
  const { t } = useApp();

  return (
    <>
      {/* In the app the result is a screen of its own; the website keeps the form above it. */}
      <div className="hidden standalone:block">
        <AppScreenHeader
          title={t.result.shareText}
          onBack={onBack}
          trailing={
            <button
              type="button"
              onClick={onShare}
              aria-label={t.result.share}
              className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-900 transition-colors active:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-white dark:active:bg-slate-800"
            >
              <Share2 aria-hidden="true" className="h-5 w-5" />
            </button>
          }
        />
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <VerdictCard result={result} scanned={scanned} headingRef={headingRef} />
          <div className="grid gap-2 sm:grid-cols-2">
            <button type="button" onClick={onReset} className={BTN_PRIMARY}>
              <RotateCcw aria-hidden="true" className="h-4 w-4" />
              {t.result.checkAnother}
            </button>
            <button type="button" onClick={onShare} className={BTN_SECONDARY}>
              <Share2 aria-hidden="true" className="h-4 w-4" />
              <span aria-live="polite">{isCopied ? t.result.copied : t.result.share}</span>
            </button>
          </div>
        </div>
        <div className="space-y-4">
          <RecordCard result={result} />
          <DeviceCard device={result.device} />
        </div>
      </div>

      <div className="flex items-start gap-3 px-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
        <Scale aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          <span className="font-semibold text-slate-900 dark:text-white">{t.hero.disclaimerTitle}: </span>
          {t.hero.disclaimerText}
        </p>
      </div>
    </>
  );
}

/** The active record with the store's phone and the dispute form, or what is known about a phone without one. */
function RecordCard({ result }: { result: ImeiLookupResponse }) {
  const { t } = useApp();
  const r = t.result;
  const record = result.activeRecord;

  if (!record) {
    if (!result.ownerRegistered && !result.soldBy && !result.paidOffHistoryCount) return null;
    return (
      <div className={`${CARD} space-y-3`}>
        <h3 className={CARD_TITLE}>{r.recordDetails}</h3>
        {result.ownerRegistered && (
          <p className={NOTE}>
            <UserCheck aria-hidden="true" className={NOTE_ICON} />
            {r.ownerRegistered}
          </p>
        )}
        {result.soldBy && (
          <p className={NOTE}>
            <Store aria-hidden="true" className={NOTE_ICON} />
            {r.soldByStore
              .replace("{store}", result.soldBy.storeName)
              .replace("{date}", new Date(result.soldBy.date).toLocaleDateString("ru-RU"))}
          </p>
        )}
        {result.paidOffHistoryCount > 0 && (
          <p className={NOTE}>
            <Info aria-hidden="true" className={NOTE_ICON} />
            {r.paidOffHistory.replace("{count}", String(result.paidOffHistoryCount))}
          </p>
        )}
      </div>
    );
  }

  const tel = record.contactInfo ? telHref(record.contactInfo) : null;
  return (
    <div className={CARD}>
      <h3 className={CARD_TITLE}>{r.recordDetails}</h3>
      <dl className="mt-1">
        {record.storeName && <InfoRow Icon={Building2} label={r.storeName}>{record.storeName}</InfoRow>}
        <InfoRow Icon={Calendar} label={r.reportedDate}>
          <time dateTime={record.reportedDate} className="tabular-nums">
            {new Date(record.reportedDate).toLocaleDateString("ru-RU")}
          </time>
        </InfoRow>
        {record.contractNumber && (
          <InfoRow Icon={Hash} label={r.contractNumber}>
            <span className="font-mono">{record.contractNumber}</span>
          </InfoRow>
        )}
        {record.contactInfo && !tel && <InfoRow Icon={Phone} label={r.contact}>{record.contactInfo}</InfoRow>}
      </dl>
      {record.description && (
        <p className={`${NOTE} border-t border-slate-200 pt-3 dark:border-slate-800`}>
          <FileText aria-hidden="true" className={NOTE_ICON} />
          <span>
            <span className="sr-only">{r.notes}: </span>
            {record.description}
          </span>
        </p>
      )}
      <div className="mt-4 space-y-2">
        {tel && (
          <a href={tel} className={BTN_PRIMARY}>
            <Phone aria-hidden="true" className="h-4 w-4 shrink-0" />
            <span className="py-1.5 text-center leading-snug">
              {r.callStore}
              <span className="block font-mono text-xs font-medium">{record.contactInfo}</span>
            </span>
          </a>
        )}
        <DisputeForm key={result.luhn.normalized} imei={result.luhn.normalized} />
      </div>
    </div>
  );
}

/** What the TAC (first 8 digits) tells. The name itself is in the verdict card, next to the IMEI. */
function DeviceCard({ device }: { device: ImeiLookupResponse["device"] }) {
  const { t } = useApp();
  const r = t.result;
  return (
    <div className={CARD}>
      <h3 className={CARD_TITLE}>{r.deviceSpecs}</h3>
      <dl className="mt-1">
        <InfoRow Icon={Cpu} label={r.tac}>
          <span className="font-mono">{device.tac}</span>
        </InfoRow>
        {/* A brand guessed from the TAC prefix is not shown: a wrong model name looks worse than none. */}
        {device.recognized && <InfoRow Icon={Smartphone} label={r.os}>{device.os}</InfoRow>}
        {device.releaseYear && <InfoRow Icon={CalendarDays} label={r.releaseYear}>{device.releaseYear}</InfoRow>}
        {device.network && <InfoRow Icon={Signal} label={r.network}>{device.network}</InfoRow>}
      </dl>
      {!device.recognized && <p className="text-pretty text-sm leading-relaxed text-slate-600 dark:text-slate-400">{r.modelUnknown}</p>}
      {device.mdmRiskNote && (
        <p className={`${NOTE} mt-2 rounded-xl bg-slate-100 p-3 dark:bg-slate-800`}>
          <Info aria-hidden="true" className={NOTE_ICON} />
          <span>
            <span className="font-semibold">{r.mdmNoteLabel}: </span>
            {device.mdmRiskNote}
          </span>
        </p>
      )}
    </div>
  );
}
