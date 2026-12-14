"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, HandHeart, Info, Phone, Send, Smartphone, UserRound } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { AuthError, AuthField, SubmitButton } from "@/components/auth/AuthFields";
import { FOUND_LIMITS } from "@/lib/found-limits";
import type { AppStrings } from "@/lib/i18n-app";

type ErrorKey = keyof AppStrings["found"]["errors"];

const EMPTY = { imei: "", name: "", phone: "", message: "" };

const TEXTAREA =
  "w-full resize-y rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition " +
  "placeholder:text-slate-400 hover:border-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/15 " +
  "dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:hover:border-slate-600 dark:focus:border-blue-400";

/** A finder leaves their contact; the owner of a phone reported lost is told, the admin always is. */
export default function FoundPhonePage() {
  const { t } = useApp();
  const f = t.app.found;
  const [form, setForm] = useState(EMPTY);
  const [hasConsent, setHasConsent] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<{ key: ErrorKey; nonce: number } | null>(null);
  const [result, setResult] = useState<{ matched: boolean } | null>(null);

  const set = (key: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const fail = (key: ErrorKey) => setError((prev) => ({ key, nonce: (prev?.nonce ?? 0) + 1 }));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setIsSending(true);
    try {
      const res = await fetch("/api/found", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, consent: hasConsent }),
      });
      if (res.status === 429) return fail("RATE_LIMITED");
      const data = (await res.json().catch(() => ({}))) as { matched?: boolean; error?: string };
      if (!res.ok) return fail(data.error && data.error in f.errors ? (data.error as ErrorKey) : "GENERIC");
      setError(null);
      setResult({ matched: Boolean(data.matched) });
    } catch {
      fail("GENERIC");
    } finally {
      setIsSending(false);
    }
  }

  function reset() {
    setForm(EMPTY);
    setHasConsent(false);
    setResult(null);
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 standalone:py-4 sm:py-14">
      <header className="flex items-start gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
          <HandHeart aria-hidden className="h-5 w-5" />
        </span>
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">{f.title}</h1>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{f.intro}</p>
        </div>
      </header>

      <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 sm:mt-6 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
        {result ? (
          <div role="status" className="py-6 text-center">
            <span
              className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full ${
                result.matched
                  ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400"
                  : "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300"
              }`}
            >
              {result.matched ? <CheckCircle2 aria-hidden className="h-7 w-7" /> : <Info aria-hidden className="h-7 w-7" />}
            </span>
            <h2 className="mt-4 text-lg font-semibold text-slate-900 dark:text-white">{result.matched ? f.matchedTitle : f.unmatchedTitle}</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-600 dark:text-slate-400">{result.matched ? f.matchedText : f.unmatchedText}</p>
            <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
              <button
                type="button"
                onClick={reset}
                className="inline-flex min-h-12 items-center justify-center rounded-xl border border-slate-300 bg-white px-6 text-sm font-semibold text-slate-900 transition-colors duration-150 hover:border-blue-400 hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:hover:bg-blue-500/10"
              >
                {f.another}
              </button>
              <Link href="/" className="inline-flex min-h-12 items-center justify-center rounded-xl bg-blue-600 px-6 text-sm font-semibold text-white transition-colors duration-150 hover:bg-blue-700">
                {t.nav.home}
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <AuthField
              label={f.imeiLabel}
              icon={Smartphone}
              hint={f.imeiHint}
              required
              inputMode="numeric"
              autoComplete="off"
              maxLength={19}
              pattern="[\d\s-]{15,19}"
              value={form.imei}
              onChange={set("imei")}
              className="[&_input]:font-mono"
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <AuthField label={f.nameLabel} icon={UserRound} required autoComplete="name" maxLength={FOUND_LIMITS.nameMax} value={form.name} onChange={set("name")} />
              <AuthField
                label={f.phoneLabel}
                icon={Phone}
                required
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="+998 90 123 45 67"
                maxLength={40}
                value={form.phone}
                onChange={set("phone")}
              />
            </div>
            <div>
              <label htmlFor="found-message" className="mb-1.5 block text-xs font-semibold text-slate-900 dark:text-slate-200">
                {f.messageLabel}
              </label>
              <textarea
                id="found-message"
                rows={3}
                maxLength={FOUND_LIMITS.messageMax}
                placeholder={f.messagePlaceholder}
                value={form.message}
                onChange={set("message")}
                className={TEXTAREA}
              />
            </div>

            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
              <input
                type="checkbox"
                required
                checked={hasConsent}
                onChange={(e) => setHasConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-blue-600"
              />
              {f.consent}
            </label>

            <AuthError message={error ? f.errors[error.key] : null} nonce={error?.nonce ?? 0} />
            <SubmitButton isLoading={isSending} label={f.submit} loadingLabel={f.submit} icon={Send} />
          </form>
        )}
      </div>
    </div>
  );
}
