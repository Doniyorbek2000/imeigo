"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, ChevronDown, Clock, Phone, Search, ShieldAlert, ShieldCheck, Smartphone, Trash2, XCircle } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { AuthError } from "@/components/auth/AuthFields";
import { REPORT_LIMITS, type ReportStatus } from "@/lib/community-report";
import type { OwnedPhoneView } from "@/lib/owner";
import { ownerRequest, type OwnerErrorKey } from "./api";
import { PassportQr } from "./PassportQr";
import { CARD, CTA, TILE, TONE } from "./styles";

type Props = {
  phone: OwnedPhoneView;
  removePrice: number; // so'm taken from the wallet on delete; 0 = free
  onChanged: (message: string) => Promise<void>;
};

/* Teal-kit card action: 16px radius, bold label, tonal fill (no outline). */
const TAP =
  "inline-flex min-h-12 items-center justify-center gap-1.5 text-center [&>svg]:shrink-0 text-sm font-bold leading-tight transition duration-150 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:opacity-60";
const BTN = `${TAP} rounded-2xl px-3`;
const NEUTRAL_BTN = "bg-teal-50 text-teal-900 hover:bg-teal-100 dark:bg-teal-500/15 dark:text-teal-100 dark:hover:bg-teal-500/25";
const FIELD =
  "mt-1 w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-[15px] font-normal text-slate-900 outline-none transition focus:border-teal-600 focus:ring-1 focus:ring-teal-600 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-teal-400 dark:focus:ring-teal-400";

export function PhoneCard({ phone, removePrice, onChanged }: Props) {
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
  const [error, setError] = useState<{ message: string; nonce: number } | null>(null);

  // Registered for someone else: the server sends no IMEI, so there is nothing to check or put in a QR code.
  const isHeld = !phone.imei;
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
      tile: TONE.teal,
    },
    PENDING: {
      icon: Clock,
      text: m.statusPending,
      cls: "bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-300",
      tile: TONE.amber,
    },
    PUBLISHED: {
      icon: ShieldAlert,
      text: m.statusPublished,
      cls: "bg-rose-100 text-rose-900 dark:bg-rose-500/15 dark:text-rose-300",
      tile: TONE.rose,
    },
    REJECTED: {
      icon: XCircle,
      text: m.statusRejected,
      cls: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
      tile: TONE.slate,
    },
  }[phone.reportState];
  const StateIcon = state.icon;
  const reportKind = phone.reportStatus === "LOST" ? m.lost : m.stolen;
  const model = [phone.brand, phone.model].filter(Boolean).join(" ");
  // Short card (user's request, 2026-12-18): a name and the status; numbers and people sit under "Batafsil".
  const title = phone.label || phone.holderName || model || "IMEI";

  return (
    <li className={`flex flex-col gap-3 p-4 sm:p-5 ${CARD}`}>
      <div className="flex items-center gap-3">
        <div aria-hidden className={`${TILE} h-12 w-12 ${state.tile}`}>
          <Smartphone className="h-6 w-6" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-display text-base font-extrabold leading-[22px] text-slate-900 dark:text-white">{title}</h3>
          {/* Wraps instead of truncating: the report kind after the dot matters. */}
          <span className={`mt-1 inline-flex max-w-full items-start gap-1 rounded-xl px-2.5 py-1 text-xs font-semibold leading-4 tracking-[0.2px] ${state.cls}`}>
            <StateIcon aria-hidden className="h-3.5 w-3.5 shrink-0 translate-y-px" />
            <span>
              {state.text}
              {isOpen && ` · ${reportKind}`}
            </span>
          </span>
        </div>
      </div>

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
          {/* Two text buttons, plus the delete icon while no report is open. */}
          <div className={`grid gap-2 pt-1 ${isOpen ? (isHeld ? "grid-cols-1" : "grid-cols-2") : isHeld ? "grid-cols-[minmax(0,1fr)_auto]" : "grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"}`}>
            {isOpen ? (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  if (!confirm(m.foundConfirm)) return;
                  void run(() => ownerRequest(`/api/my-phones/${encodeURIComponent(phone.id)}/found`, "POST"), m.foundDone);
                }}
                className={`${BTN} ${CTA}`}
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
            {!isHeld && (
              <Link href={`/?imei=${phone.imei}`} className={`${BTN} ${NEUTRAL_BTN}`}>
                <Search aria-hidden className="h-4 w-4" />
                {m.checkBtn}
              </Link>
            )}
            {!isOpen && (
              <button
                type="button"
                disabled={isBusy}
                aria-label={`${m.deleteBtn}: ${phone.imei || title}`}
                onClick={() => {
                  const priceLine = removePrice > 0 ? `\n${m.deletePrice.replace("{price}", removePrice.toLocaleString("ru-RU"))}` : "";
                  if (!confirm(m.deleteConfirm + priceLine)) return;
                  void run(() => ownerRequest(`/api/my-phones/${encodeURIComponent(phone.id)}`, "DELETE"), m.deleted);
                }}
                className={`${TAP} w-12 rounded-2xl bg-slate-100 text-slate-600 hover:bg-rose-100 hover:text-rose-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-rose-500/15 dark:hover:text-rose-300`}
              >
                <Trash2 aria-hidden className="h-4 w-4" />
              </button>
            )}
          </div>
          <AuthError message={error?.message ?? null} nonce={error?.nonce ?? 0} />
          {/* A missing second SIM blocks lost-phone codes, so its input stays in sight until it is filled. */}
          {!phone.backupPhone && <BackupSim phone={phone} onSaved={() => onChanged(m.backupSaved)} />}
          {!isHeld && <PassportQr imei={phone.imei} title={m.passportTitle} hint={m.passportHint} />}
          <details className="group text-xs leading-5 text-slate-600 dark:text-slate-400">
            <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 font-semibold text-teal-800 dark:text-teal-300 [&::-webkit-details-marker]:hidden">
              <ChevronDown aria-hidden className="h-4 w-4 transition-transform group-open:rotate-180" />
              {m.details}
            </summary>
            <PhoneDetails phone={phone} model={model} />
            {phone.backupPhone && <BackupSim phone={phone} onSaved={() => onChanged(m.backupSaved)} />}
          </details>
        </>
      )}
    </li>
  );
}

/** Everything the short card hides: model, numbers, the person it was registered for, earlier owners. */
function PhoneDetails({ phone, model }: { phone: OwnedPhoneView; model: string }) {
  const { t } = useApp();
  const m = t.myPhones;
  const rows: [string, string][] = [
    ...(phone.imei ? [["IMEI", phone.imei] as [string, string]] : []),
    ...(phone.imei2 ? [["IMEI2", phone.imei2] as [string, string]] : []),
    ...(phone.serialNumber ? [["S/N", phone.serialNumber] as [string, string]] : []),
  ];
  return (
    <div className="flex flex-col gap-1 pb-1">
      {model && model !== phone.label && <p className="text-slate-800 dark:text-slate-200">{model}</p>}
      {phone.holderName && (
        <p className="font-semibold text-slate-800 dark:text-slate-200">
          {m.holderTag.replace("{name}", phone.holderName)}
          {phone.holderPhone && ` · ${phone.holderPhone}`}
        </p>
      )}
      <dl className="flex flex-col gap-0.5">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt className="inline">{label}: </dt>
            <dd className="inline font-mono tabular-nums text-slate-700 dark:text-slate-300">{value}</dd>
          </div>
        ))}
      </dl>
      {/* Only the current owner sees this, and only names: an earlier owner's number is never kept. */}
      {phone.previousOwners?.length > 0 && (
        <p>
          <span className="font-semibold text-slate-700 dark:text-slate-300">{m.transfer.previousOwners}:</span>{" "}
          {phone.previousOwners.join(", ")}
        </p>
      )}
    </div>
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
      className="flex flex-col gap-3 rounded-[1.5rem] border border-rose-200 bg-rose-50/80 p-4 dark:border-rose-500/30 dark:bg-rose-950/30"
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
                ? "border-teal-700 bg-teal-700 text-white dark:border-teal-300 dark:bg-teal-300 dark:text-slate-950"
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
          className="mt-0.5 h-4 w-4 shrink-0 accent-teal-600"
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
  // Required since 2026-12-17: a phone saved without it opens straight on the input.
  const isMissing = !phone.backupPhone;
  const [editing, setEditing] = useState(isMissing);
  const [value, setValue] = useState(phone.backupPhone && phone.imei ? `+${phone.backupPhone}` : "");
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
        className="inline-flex min-h-11 items-center gap-1.5 text-left text-xs font-semibold text-teal-700 underline-offset-4 hover:underline dark:text-teal-300"
      >
        <Phone aria-hidden className="h-3.5 w-3.5" />
        {phone.backupPhone ? `${m.backupTag.replace("{phone}", `+${phone.backupPhone}`)} · ${m.backupEdit}` : m.backupAdd}
      </button>
    );
  }
  return (
    <div className="space-y-2">
      {isMissing && (
        <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-900 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
          {m.backupMissing}
        </p>
      )}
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
      <div className={`grid gap-2 ${isMissing ? "grid-cols-1" : "grid-cols-2"}`}>
        <button type="button" disabled={isBusy} onClick={() => void save()} className={`${BTN} ${CTA}`}>
          {m.backupSave}
        </button>
        {!isMissing && (
          <button type="button" onClick={() => setEditing(false)} className={`${BTN} ${NEUTRAL_BTN}`}>
            {m.backupCancel}
          </button>
        )}
      </div>
      <AuthError message={error?.message ?? null} nonce={error?.nonce ?? 0} />
    </div>
  );
}
