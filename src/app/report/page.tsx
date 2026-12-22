"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Hash, KeyRound, Phone, PhoneForwarded, Send, ShieldAlert, Smartphone, UserRound } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { AuthError, AuthField, SubmitButton } from "@/components/auth/AuthFields";
import { REPORT_LIMITS, REPORT_STATUSES, type ReportStatus } from "@/lib/community-report";
import type { Dictionary } from "@/lib/i18n";

type ErrorKey = keyof Dictionary["report"]["errors"];
/** A saved phone linked to the proven number (from /api/lost/verify). */
type LinkedPhone = { id: string; name: string | null; imei: string; open: boolean };
type Stage = "form" | "code" | "pick" | "sent" | "auto" | "ticket";

const EMPTY = { imei: "", phone: "", extraPhone: "", model: "", ownerName: "", description: "", caseNumber: "" };

const TEXTAREA =
  "w-full resize-y rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition " +
  "placeholder:text-slate-400 hover:border-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/15 " +
  "dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:hover:border-slate-600 dark:focus:border-blue-400";

const CHOICE_ON = "border-rose-500 bg-rose-50 text-rose-800 dark:border-rose-400 dark:bg-rose-500/10 dark:text-rose-200";
const CHOICE_OFF = "border-slate-300 bg-white text-slate-700 hover:border-slate-400 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300";
const BTN_SECONDARY =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-6 text-sm font-semibold text-slate-900 transition-colors duration-150 hover:border-blue-400 hover:bg-blue-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:hover:bg-blue-500/10";

async function postJson(url: string, body: unknown): Promise<{ ok: boolean; status: number; data: Record<string, unknown> }> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return { ok: res.ok, status: res.status, data: (await res.json().catch(() => ({}))) as Record<string, unknown> };
}

/**
 * Owner reports a stolen or lost phone; it reaches buyers only after an admin approves it.
 * Without an IMEI: a phone saved in IMEGO under one of the given numbers is marked after an SMS code to that
 * number; when there is none (or no SMS arrives) the report goes to an admin, who finds the IMEI.
 */
export default function ReportPage() {
  const { t } = useApp();
  const r = t.report;
  const [status, setStatus] = useState<ReportStatus>("STOLEN");
  const [form, setForm] = useState(EMPTY);
  const [noImei, setNoImei] = useState(false);
  const [hasConsent, setHasConsent] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<ErrorKey | null>(null);
  const [errorNonce, setErrorNonce] = useState(0);
  const [stage, setStage] = useState<Stage>("form");
  // The number the SMS code went to, and the numbers still to try if it never arrives.
  const [codeFor, setCodeFor] = useState<{ phone: string; masked: string; rest: string[] } | null>(null);
  const [code, setCode] = useState("");
  const [linked, setLinked] = useState<LinkedPhone[]>([]);
  const [marked, setMarked] = useState<string[]>([]);

  const set = (key: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  function fail(key: ErrorKey) {
    setError(key);
    setErrorNonce((n) => n + 1);
  }

  const errorOf = (res: { status: number; data: Record<string, unknown> }): ErrorKey => {
    const key = typeof res.data.error === "string" ? res.data.error : "";
    if (key in r.errors) return key as ErrorKey;
    return res.status === 429 ? "RATE_LIMITED" : "GENERIC";
  };

  /** Busy wrapper: one request chain at a time, any network failure shown as GENERIC. */
  async function busy(run: () => Promise<void>) {
    setError(null);
    setIsSending(true);
    try {
      await run();
    } catch {
      fail("GENERIC");
    } finally {
      setIsSending(false);
    }
  }

  async function sendTicket() {
    const res = await postJson("/api/reports/no-imei", { ...form, status, consent: hasConsent });
    if (res.ok) setStage("ticket");
    else fail(errorOf(res));
  }

  /** Sends the SMS code to the first number that has saved phones; none left means the admin takes over. */
  async function tryNumbers(numbers: string[]) {
    for (let i = 0; i < numbers.length; i++) {
      const res = await postJson("/api/lost/send", { phone: numbers[i] });
      if (res.ok && typeof res.data.masked === "string") {
        setCodeFor({ phone: numbers[i], masked: res.data.masked, rest: numbers.slice(i + 1) });
        setStage("code");
        return;
      }
      // No saved phone on this number, or the SMS could not go: try the next one, then the admin.
    }
    setCodeFor(null);
    await sendTicket();
  }

  async function mark(phones: LinkedPhone[]) {
    const names: string[] = [];
    for (const p of phones) {
      const res = p.open ? { ok: true } : await postJson("/api/lost/status", { phoneId: p.id, action: status });
      if (res.ok) names.push(p.name ?? p.imei);
    }
    if (names.length === 0) return sendTicket();
    setMarked(names);
    setStage("auto");
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void busy(async () => {
      if (noImei) return tryNumbers([form.phone, form.extraPhone].map((n) => n.trim()).filter(Boolean));
      const res = await postJson("/api/reports", { ...form, status, consent: hasConsent });
      if (res.ok) setStage("sent");
      else fail(errorOf(res));
    });
  };

  const confirmCode = (e: React.FormEvent) => {
    e.preventDefault();
    if (!codeFor) return;
    void busy(async () => {
      const res = await postJson("/api/lost/verify", { phone: codeFor.phone, code });
      if (!res.ok) return fail(res.status === 429 ? "RATE_LIMITED" : "INVALID_CODE");
      const phones = (res.data.phones as LinkedPhone[] | undefined) ?? [];
      // One phone on the number: mark it. Several (a family's): the owner picks which one was taken.
      if (phones.length === 1) return mark(phones);
      if (phones.length === 0) return sendTicket();
      setLinked(phones);
      setStage("pick");
    });
  };

  const noSms = () => void busy(() => tryNumbers(codeFor?.rest ?? []));

  function reset() {
    setForm(EMPTY);
    setHasConsent(false);
    setStatus("STOLEN");
    setStage("form");
    setCodeFor(null);
    setCode("");
    setLinked([]);
    setMarked([]);
  }

  const done =
    stage === "sent"
      ? { title: r.sentTitle, text: r.sentText }
      : stage === "ticket"
        ? { title: r.sentTitle, text: r.ticketText }
        : stage === "auto"
          ? { title: r.autoTitle, text: r.autoText.replace("{names}", marked.join(", ")) }
          : null;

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
          <li key={step} className="flex gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-sm leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-50 font-mono text-xs font-semibold text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">{i + 1}</span>
            {step}
          </li>
        ))}
      </ol>

      <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 sm:mt-6 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
        {done ? (
          <div role="status" className="py-6 text-center">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
              <CheckCircle2 aria-hidden className="h-7 w-7" />
            </span>
            <h2 className="mt-4 text-lg font-semibold text-slate-900 dark:text-white">{done.title}</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-600 dark:text-slate-400">{done.text}</p>
            <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
              <button type="button" onClick={reset} className={BTN_SECONDARY}>
                {r.another}
              </button>
              <Link href="/" className="inline-flex min-h-12 items-center justify-center rounded-xl bg-blue-600 px-6 text-sm font-semibold text-white transition-colors duration-150 hover:bg-blue-700">
                {t.nav.home}
              </Link>
            </div>
          </div>
        ) : stage === "code" && codeFor ? (
          <form onSubmit={confirmCode} className="space-y-4">
            <p aria-live="polite" className="text-sm text-slate-800 dark:text-slate-200">
              {r.codeSentTo.replace("{masked}", codeFor.masked)}
            </p>
            <AuthField
              label={r.codeLabel}
              icon={KeyRound}
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              className="[&_input]:font-mono [&_input]:tracking-[0.3em]"
            />
            <AuthError message={error ? r.errors[error] : null} nonce={errorNonce} />
            <SubmitButton isLoading={isSending} label={r.confirmBtn} loadingLabel={r.confirmBtn} icon={KeyRound} />
            <button type="button" onClick={noSms} disabled={isSending} className={`${BTN_SECONDARY} w-full`}>
              {r.noSmsBtn}
            </button>
          </form>
        ) : stage === "pick" ? (
          <div className="space-y-3">
            <ul className="space-y-2">
              {linked.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    disabled={isSending}
                    onClick={() => void busy(() => mark([p]))}
                    className="flex min-h-12 w-full items-center gap-3 rounded-xl border border-slate-300 bg-white px-4 text-left text-sm font-semibold text-slate-900 transition-colors hover:border-rose-400 hover:bg-rose-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:hover:bg-rose-500/10"
                  >
                    <Smartphone aria-hidden className="h-5 w-5 shrink-0 text-slate-500" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{p.name ?? p.imei}</span>
                      <span className="block font-mono text-xs font-normal text-slate-500 tabular-nums dark:text-slate-400">{p.imei}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <AuthError message={error ? r.errors[error] : null} nonce={errorNonce} />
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

            {noImei ? (
              <>
                <p className="rounded-xl bg-blue-50 p-3 text-xs leading-relaxed text-blue-900 dark:bg-blue-500/10 dark:text-blue-100">{r.noImeiHint}</p>
                <AuthField
                  label={r.modelLabel}
                  icon={Smartphone}
                  required
                  minLength={2}
                  maxLength={REPORT_LIMITS.modelMax}
                  autoComplete="off"
                  placeholder={r.modelPlaceholder}
                  value={form.model}
                  onChange={set("model")}
                />
                <AuthField
                  label={r.ownerNameLabel}
                  icon={UserRound}
                  required
                  minLength={2}
                  maxLength={REPORT_LIMITS.nameMax}
                  autoComplete="name"
                  value={form.ownerName}
                  onChange={set("ownerName")}
                />
              </>
            ) : (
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
            )}
            <button
              type="button"
              onClick={() => setNoImei((v) => !v)}
              className="-my-2 inline-flex min-h-11 items-center text-sm font-semibold text-blue-700 underline underline-offset-4 dark:text-blue-300"
            >
              {noImei ? r.withImeiToggle : r.noImeiToggle}
            </button>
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
            <AuthField
              label={r.extraPhoneLabel}
              icon={PhoneForwarded}
              hint={r.extraPhoneHint}
              type="tel"
              inputMode="tel"
              autoComplete="off"
              placeholder="+998 90 123 45 67"
              maxLength={40}
              value={form.extraPhone}
              onChange={set("extraPhone")}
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
              <p className="mt-1 text-right text-xs tabular-nums text-slate-500 dark:text-slate-400">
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
