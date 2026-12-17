"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Clock, Phone, QrCode, Search, ShieldAlert, ShieldCheck, Smartphone, Trash2, XCircle } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { AuthError } from "@/components/auth/AuthFields";
import { REPORT_LIMITS, type ReportStatus } from "@/lib/community-report";
import type { OwnedPhoneView } from "@/lib/owner";
import { ownerRequest, type OwnerErrorKey } from "./api";
import { PassportQr } from "./PassportQr";

type Props = {
  phone: OwnedPhoneView;
  onChanged: (message: string) => Promise<void>;
};

/* Kit card action: 12px radius, label-md weight, tonal fill (no outline). */
const TAP =
  "inline-flex min-h-11 items-center justify-center gap-1.5 text-center text-sm font-semibold leading-tight transition duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-60";
const BTN = `${TAP} rounded-xl px-3`;
const NEUTRAL_BTN = "bg-slate-100 text-slate-900 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700";
const FIELD =
  "mt-1 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-[15px] font-normal text-slate-900 outline-none transition focus:border-blue-600 focus:ring-1 focus:ring-blue-600 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-blue-400 dark:focus:ring-blue-400";

export function PhoneCard({ phone, onChanged }: Props) {
  const { t } = useApp();
  const m = t.myPhones;
  const [isReporting, setIsReporting] = useState(false);
  const [report, setReport] = useState<ReportDraft>({
    status: "STOLEN",
    description: "",
    caseNumber: "",
    consent: false,
  });
  const [isBusy, setIsBusy] = useState(false);
  const [showPassport, setShowPassport] = useState(false);
  const [error, setError] = useState<{ message: string; nonce: number } | null>(null);

  const isOpen = phone.reportState === "PENDING" || phone.reportState === "PUBLISHED";
  const fail = (key: OwnerErrorKey) =>
    setError((prev) => ({ message: m.errors[key] ?? m.errors.GENERIC, nonce: (prev?.nonce ?? 0) + 1 }));

  const run = async (request: () => Promise<OwnerErrorKey | null>, okMessage: string) => {
    setIsBusy(true);
    const err = await request();
    setIsBusy(false);
    if (err) return fail(err);
    setError(null);
    setIsReporting(false);
    await onChanged(okMessage);
  };

  // Kit status semantics: Faol = success, Tekshiruvda = warning, O'g'irlangan = danger, no data = neutral.
  const state = {
    NONE: {
      icon: ShieldCheck,
      text: m.statusProtected,
      cls: "bg-emerald-100 text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-300",
      tile: "bg-blue-50 text-blue-800 dark:bg-blue-500/15 dark:text-blue-200",
    },
    PENDING: {
      icon: Clock,
      text: m.statusPending,
      cls: "bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-300",
      tile: "bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-300",
    },
    PUBLISHED: {
      icon: ShieldAlert,
      text: m.statusPublished,
      cls: "bg-rose-100 text-rose-900 dark:bg-rose-500/15 dark:text-rose-300",
      tile: "bg-rose-100 text-rose-900 dark:bg-rose-500/15 dark:text-rose-300",
    },
    REJECTED: {
      icon: XCircle,
      text: m.statusRejected,
      cls: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
      tile: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
    },
  }[phone.reportState];
  const StateIcon = state.icon;
  const reportKind = phone.reportStatus === "LOST" ? m.lost : m.stolen;
  const model = [phone.brand, phone.model].filter(Boolean).join(" ");

  return (
    <li className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-3">
          <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${state.tile}`}>
            <Smartphone aria-hidden className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h3 className="truncate font-sans text-base font-semibold leading-[22px] text-slate-900 dark:text-slate-100">
              {phone.label || model || "IMEI"}
            </h3>
            <p className="font-mono text-[13px] font-medium leading-[18px] tracking-[0.25px] tabular-nums text-slate-600 dark:text-slate-400">
              <span className="sr-only">IMEI1 </span>
              {phone.imei}
            </p>
          </div>
        </div>
        <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold tracking-[0.2px] ${state.cls}`}>
          <StateIcon aria-hidden className="h-3.5 w-3.5" />
          {state.text}
          {isOpen && ` · ${reportKind}`}
        </span>
      </div>

      {((phone.label && model) || phone.imei2 || phone.serialNumber || phone.holderName) && (
        <div className="flex flex-col gap-0.5 text-xs leading-4 text-slate-600 dark:text-slate-400">
          {phone.holderName && (
            <p className="font-semibold text-slate-800 dark:text-slate-200">
              {m.holderTag.replace("{name}", phone.holderName)}
              {phone.holderPhone && ` · ${phone.holderPhone}`}
            </p>
          )}
          {phone.label && model && <p>{model}</p>}
          {(phone.imei2 || phone.serialNumber) && (
            <dl className="flex flex-wrap gap-x-3 gap-y-0.5">
              {phone.imei2 && (
                <div>
                  <dt className="inline">IMEI2 </dt>
                  <dd className="inline font-mono tabular-nums text-slate-700 dark:text-slate-300">{phone.imei2}</dd>
                </div>
              )}
              {phone.serialNumber && (
                <div>
                  <dt className="inline">S/N </dt>
                  <dd className="inline font-mono text-slate-700 dark:text-slate-300">{phone.serialNumber}</dd>
                </div>
              )}
            </dl>
          )}
        </div>
      )}

      {/* Only the current owner sees this, and only names: an earlier owner's number is never kept. */}
      {phone.previousOwners?.length > 0 && (
        <p className="text-xs leading-4 text-slate-600 dark:text-slate-400">
          <span className="font-semibold text-slate-700 dark:text-slate-300">{m.transfer.previousOwners}:</span>{" "}
          {phone.previousOwners.join(", ")}
        </p>
      )}

      {isReporting ? (
        <ReportForm
          report={report}
          setReport={setReport}
          isBusy={isBusy}
          error={error}
          onSubmit={() => void run(() => ownerRequest(`/api/my-phones/${encodeURIComponent(phone.id)}/report`, "POST", report), m.reportSent)}
          onCancel={() => {
            setIsReporting(false);
            setError(null);
          }}
        />
      ) : (
        <>
          {/* Phones: two columns (icon buttons drop to a second row); one row from sm, where it fits. */}
          <div className={`grid grid-cols-2 gap-2 pt-1 ${isOpen ? "sm:grid-cols-[1fr_1fr_auto]" : "sm:grid-cols-[1fr_1fr_auto_auto]"}`}>
            {isOpen ? (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  if (!confirm(m.foundConfirm)) return;
                  void run(() => ownerRequest(`/api/my-phones/${encodeURIComponent(phone.id)}/found`, "POST"), m.foundDone);
                }}
                className={`${BTN} bg-emerald-600 text-white hover:bg-emerald-700`}
              >
                <CheckCircle2 aria-hidden className="h-4 w-4" />
                {m.foundBtn}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setIsReporting(true)}
                className={`${BTN} bg-rose-100 text-rose-900 hover:bg-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:hover:bg-rose-500/25`}
              >
                <ShieldAlert aria-hidden className="h-4 w-4" />
                {m.reportBtn}
              </button>
            )}
            <Link href={`/?imei=${phone.imei}`} className={`${BTN} ${NEUTRAL_BTN}`}>
              <Search aria-hidden className="h-4 w-4" />
              {m.checkBtn}
            </Link>
            <button
              type="button"
              aria-label={m.passportBtn}
              aria-expanded={showPassport}
              onClick={() => setShowPassport((v) => !v)}
              className={`${TAP} w-full rounded-xl sm:w-11 ${showPassport ? "bg-blue-600 text-white hover:bg-blue-700" : NEUTRAL_BTN}`}
            >
              <QrCode aria-hidden className="h-4 w-4" />
            </button>
            {!isOpen && (
              <button
                type="button"
                disabled={isBusy}
                aria-label={`${m.deleteBtn}: ${phone.imei}`}
                onClick={() => {
                  if (!confirm(m.deleteConfirm)) return;
                  void run(() => ownerRequest(`/api/my-phones/${encodeURIComponent(phone.id)}`, "DELETE"), m.deleted);
                }}
                className={`${TAP} w-full rounded-xl sm:w-11 bg-slate-100 text-slate-600 hover:bg-rose-100 hover:text-rose-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-rose-500/15 dark:hover:text-rose-300`}
              >
                <Trash2 aria-hidden className="h-4 w-4" />
              </button>
            )}
          </div>
          <BackupSim phone={phone} onSaved={() => onChanged(m.backupSaved)} />
          {showPassport && <PassportQr imei={phone.imei} title={m.passportTitle} hint={m.passportHint} />}
          <AuthError message={error?.message ?? null} nonce={error?.nonce ?? 0} />
        </>
      )}
    </li>
  );
}

type ReportDraft = { status: ReportStatus; description: string; caseNumber: string; consent: boolean };

type ReportFormProps = {
  report: ReportDraft;
  setReport: React.Dispatch<React.SetStateAction<ReportDraft>>;
  isBusy: boolean;
  error: { message: string; nonce: number } | null;
  onSubmit: () => void;
  onCancel: () => void;
};

/** Stolen / lost report, styled as the kit's "Xabar yuborish" sheet. */
function ReportForm({ report, setReport, isBusy, error, onSubmit, onCancel }: ReportFormProps) {
  const { t } = useApp();
  const m = t.myPhones;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
      className="flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 dark:border-rose-500/30 dark:bg-rose-950/30"
    >
      <p className="font-display text-base font-bold text-rose-900 dark:text-rose-200">{m.reportTitle}</p>
      <div role="radiogroup" aria-label={m.reportTitle} className="grid grid-cols-2 gap-2">
        {(["STOLEN", "LOST"] as const).map((s) => (
          <button
            key={s}
            type="button"
            role="radio"
            aria-checked={report.status === s}
            onClick={() => setReport((r) => ({ ...r, status: s }))}
            className={`${TAP} rounded-full border px-4 ${
              report.status === s
                ? "border-blue-950 bg-blue-950 text-white dark:border-blue-200 dark:bg-blue-200 dark:text-slate-950"
                : "border-slate-200 bg-white text-slate-900 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            }`}
          >
            {s === "STOLEN" ? m.stolen : m.lost}
          </button>
        ))}
      </div>
      <label className="block text-xs font-semibold text-slate-900 dark:text-slate-100">
        {m.descLabel}
        <textarea
          required
          minLength={REPORT_LIMITS.descriptionMin}
          maxLength={REPORT_LIMITS.descriptionMax}
          rows={3}
          value={report.description}
          onChange={(e) => setReport((r) => ({ ...r, description: e.target.value }))}
          placeholder={m.descPlaceholder}
          className={`${FIELD} resize-y`}
        />
      </label>
      <label className="block text-xs font-semibold text-slate-900 dark:text-slate-100">
        {m.caseLabel}
        <input
          maxLength={REPORT_LIMITS.caseMax}
          value={report.caseNumber}
          onChange={(e) => setReport((r) => ({ ...r, caseNumber: e.target.value }))}
          className={`${FIELD} min-h-12`}
        />
      </label>
      <label className="flex items-start gap-2 text-xs leading-4 text-slate-700 dark:text-slate-300">
        <input
          type="checkbox"
          checked={report.consent}
          onChange={(e) => setReport((r) => ({ ...r, consent: e.target.checked }))}
          className="mt-0.5 h-4 w-4 shrink-0 accent-blue-600"
        />
        {m.consent}
      </label>
      <AuthError message={error?.message ?? null} nonce={error?.nonce ?? 0} />
      <div className="grid grid-cols-2 gap-2">
        <button type="submit" disabled={isBusy} className={`${BTN} bg-rose-600 text-white hover:bg-rose-700`}>
          <ShieldAlert aria-hidden className="h-4 w-4" />
          {isBusy ? m.loading : m.sendReport}
        </button>
        <button type="button" onClick={onCancel} className={`${BTN} ${NEUTRAL_BTN}`}>
          {m.cancel}
        </button>
      </div>
    </form>
  );
}

/** The second SIM number: an SMS code to it lets the owner mark the phone lost when the main SIM is gone. */
function BackupSim({ phone, onSaved }: { phone: OwnedPhoneView; onSaved: () => Promise<void> }) {
  const { t } = useApp();
  const m = t.myPhones;
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(phone.backupPhone ? `+${phone.backupPhone}` : "");
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<{ message: string; nonce: number } | null>(null);

  const save = async () => {
    setIsBusy(true);
    const err = await ownerRequest(`/api/my-phones/${encodeURIComponent(phone.id)}`, "PATCH", { backupPhone: value });
    setIsBusy(false);
    if (err) return setError((prev) => ({ message: m.errors[err] ?? m.errors.GENERIC, nonce: (prev?.nonce ?? 0) + 1 }));
    setEditing(false);
    await onSaved();
  };

  if (!editing) {
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        className="inline-flex min-h-11 items-center gap-1.5 text-left text-xs font-semibold text-blue-700 underline-offset-4 hover:underline dark:text-blue-300"
      >
        <Phone aria-hidden className="h-3.5 w-3.5" />
        {phone.backupPhone ? `${m.backupTag.replace("{phone}", `+${phone.backupPhone}`)} · ${m.backupEdit}` : m.backupAdd}
      </button>
    );
  }
  return (
    <div className="space-y-2">
      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
        {m.backupPhoneLabel}
        <input
          type="tel"
          inputMode="tel"
          autoComplete="off"
          maxLength={40}
          placeholder="+998 90 123 45 67"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className={FIELD}
        />
      </label>
      <p className="text-xs text-slate-600 dark:text-slate-400">{m.backupPhoneHint}</p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" disabled={isBusy} onClick={() => void save()} className={`${BTN} bg-blue-600 text-white hover:bg-blue-700`}>
          {m.backupSave}
        </button>
        <button type="button" onClick={() => setEditing(false)} className={`${BTN} ${NEUTRAL_BTN}`}>
          {m.backupCancel}
        </button>
      </div>
      <AuthError message={error?.message ?? null} nonce={error?.nonce ?? 0} />
    </div>
  );
}
