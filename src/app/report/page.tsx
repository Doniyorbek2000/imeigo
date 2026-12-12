"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Hash, Phone, Send, ShieldAlert, Smartphone } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { AuthError, AuthField, SubmitButton } from "@/components/auth/AuthFields";
import { REPORT_LIMITS, REPORT_STATUSES, type ReportStatus } from "@/lib/community-report";
import type { Dictionary } from "@/lib/i18n";

type ErrorKey = keyof Dictionary["report"]["errors"];

const EMPTY = { imei: "", phone: "", description: "", caseNumber: "" };

const TEXTAREA =
  "w-full resize-y rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition " +
  "placeholder:text-slate-400 hover:border-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/15 " +
  "dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:hover:border-slate-600 dark:focus:border-blue-400";

const CHOICE_ON = "border-rose-500 bg-rose-50 text-rose-800 dark:border-rose-400 dark:bg-rose-500/10 dark:text-rose-200";
const CHOICE_OFF = "border-slate-300 bg-white text-slate-700 hover:border-slate-400 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300";

/** Owner reports a stolen or lost phone; it reaches buyers only after an admin approves it. */
export default function ReportPage() {
  const { t } = useApp();
  const r = t.report;
  const [status, setStatus] = useState<ReportStatus>("STOLEN");
  const [form, setForm] = useState(EMPTY);
  const [hasConsent, setHasConsent] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<ErrorKey | null>(null);
  const [errorNonce, setErrorNonce] = useState(0);
  const [isSent, setIsSent] = useState(false);

  const set = (key: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  function fail(key: ErrorKey) {
    setError(key);
    setErrorNonce((n) => n + 1);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setIsSending(true);
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, status, consent: hasConsent }),
      });
      if (res.ok) {
        setIsSent(true);
        return;
      }
      if (res.status === 429) return fail("RATE_LIMITED");
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      fail(data.error && data.error in r.errors ? (data.error as ErrorKey) : "GENERIC");
    } catch {
      fail("GENERIC");
    } finally {
      setIsSending(false);
    }
  }

  function reset() {
    setForm(EMPTY);
    setHasConsent(false);
    setStatus("STOLEN");
    setIsSent(false);
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 standalone:py-4 sm:py-14">
      {/* Form styling follows kit screen 34: title row, short intro, hairline white sheet, 12px controls. */}
      <header className="flex items-start gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400">
          <ShieldAlert aria-hidden className="h-5 w-5" />
        </span>
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">{r.title}</h1>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{r.intro}</p>
        </div>
      </header>

      <ol className="mt-4 grid gap-2 sm:mt-6 sm:grid-cols-3 sm:gap-3">
        {r.steps.map((step, i) => (
          <li key={step} className="flex gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-50 font-mono text-[11px] font-semibold text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">{i + 1}</span>
            {step}
          </li>
        ))}
      </ol>

      <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 sm:mt-6 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
        {isSent ? (
          <div role="status" className="py-6 text-center">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
              <CheckCircle2 aria-hidden className="h-7 w-7" />
            </span>
            <h2 className="mt-4 text-lg font-semibold text-slate-900 dark:text-white">{r.sentTitle}</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-600 dark:text-slate-400">{r.sentText}</p>
            <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
              <button type="button" onClick={reset} className="inline-flex min-h-12 items-center justify-center rounded-xl border border-slate-300 bg-white px-6 text-sm font-semibold text-slate-900 transition-colors duration-150 hover:border-blue-400 hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:hover:bg-blue-500/10">
                {r.another}
              </button>
              <Link href="/" className="inline-flex min-h-12 items-center justify-center rounded-xl bg-blue-600 px-6 text-sm font-semibold text-white transition-colors duration-150 hover:bg-blue-700">
                {t.nav.home}
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <fieldset>
              <legend className="mb-1.5 text-xs font-semibold text-slate-900 dark:text-slate-200">{r.statusLabel}</legend>
              <div className="grid grid-cols-2 gap-2">
                {REPORT_STATUSES.map((s) => (
                  <label
                    key={s}
                    className={`flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border text-sm font-semibold transition-colors duration-150 has-focus-visible:ring-4 has-focus-visible:ring-blue-500/20 ${
                      status === s ? CHOICE_ON : CHOICE_OFF
                    }`}
                  >
                    <input type="radio" name="status" value={s} checked={status === s} onChange={() => setStatus(s)} className="sr-only" />
                    {s === "STOLEN" ? r.stolen : r.lost}
                  </label>
                ))}
              </div>
            </fieldset>

            <AuthField
              label={r.imeiLabel}
              icon={Smartphone}
              hint={r.imeiHint}
              required
              inputMode="numeric"
              autoComplete="off"
              maxLength={19}
              pattern="[\d\s-]{15,19}"
              value={form.imei}
              onChange={set("imei")}
              className="[&_input]:font-mono"
            />
            <AuthField
              label={r.phoneLabel}
              icon={Phone}
              hint={r.phoneHint}
              required
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="+998 90 123 45 67"
              value={form.phone}
              onChange={set("phone")}
            />
            <div>
              <label htmlFor="report-desc" className="mb-1.5 block text-xs font-semibold text-slate-900 dark:text-slate-200">
                {r.descLabel}
                <span aria-hidden className="ml-0.5 text-rose-500">*</span>
              </label>
              <textarea
                id="report-desc"
                required
                rows={4}
                minLength={REPORT_LIMITS.descriptionMin}
                maxLength={REPORT_LIMITS.descriptionMax}
                placeholder={r.descPlaceholder}
                value={form.description}
                onChange={set("description")}
                className={TEXTAREA}
              />
              <p className="mt-1 text-right text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                {form.description.length}/{REPORT_LIMITS.descriptionMax}
              </p>
            </div>
            <AuthField
              label={r.caseLabel}
              icon={Hash}
              hint={r.caseHint}
              maxLength={REPORT_LIMITS.caseMax}
              autoComplete="off"
              value={form.caseNumber}
              onChange={set("caseNumber")}
            />

            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
              <input
                type="checkbox"
                required
                checked={hasConsent}
                onChange={(e) => setHasConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-blue-600"
              />
              {r.consent}
            </label>

            <AuthError message={error ? r.errors[error] : null} nonce={errorNonce} />
            <SubmitButton isLoading={isSending} label={r.submit} loadingLabel={r.submit} icon={Send} />
          </form>
        )}
      </div>
    </div>
  );
}
