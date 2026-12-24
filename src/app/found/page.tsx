"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, HandHeart, Info, Loader2, Phone, Send, Smartphone, UserRound } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { AuthError, AuthField, SubmitButton } from "@/components/auth/AuthFields";
import { BarcodeScanButton } from "@/components/BarcodeScanButton";
import { FOUND_LIMITS } from "@/lib/found-limits";
import type { AppStrings } from "@/lib/i18n-app";

type ErrorKey = keyof AppStrings["found"]["errors"];
type OwnerContact = { name: string; phones: string[]; device: string | null };

const EMPTY = { imei: "", message: "" };
const IMEI_DIGITS = 15;

/** "+998901234567" → "+998 90 123 45 67". */
function prettyPhone(p: string): string {
  const m = /^\+998(\d{2})(\d{3})(\d{2})(\d{2})$/.exec(p);
  return m ? `+998 ${m[1]} ${m[2]} ${m[3]} ${m[4]}` : p;
}

/** The owner's contact once 15 digits are typed — for a phone its owner marked LOST or STOLEN. */
function useOwnerContact(imei: string): { contact: OwnerContact | null; isLooking: boolean } {
  const digits = imei.replace(/\D/g, "");
  const [state, setState] = useState<{ imei: string; contact: OwnerContact | null } | null>(null);
  useEffect(() => {
    if (digits.length !== IMEI_DIGITS) return;
    const controller = new AbortController();
    fetch(`/api/found/contact?imei=${digits}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : { contact: null }))
      .then((d: { contact?: OwnerContact | null }) => setState({ imei: digits, contact: d.contact ?? null }))
      .catch(() => undefined);
    return () => controller.abort();
  }, [digits]);
  const isCurrent = state?.imei === digits;
  return { contact: isCurrent ? state.contact : null, isLooking: digits.length === IMEI_DIGITS && !isCurrent };
}

/** "Egasining raqamlari" (extra number first, then main) with call buttons, before sending and on the thank-you screen. */
function ExtraPhone({ contact, label, call }: { contact: OwnerContact; label: string; call: string }) {
  return (
    <div className="mt-3">
      <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">{label}</p>
      <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
        {contact.phones.map((phone) => (
          <a
            key={phone}
            href={`tel:${phone}`}
            aria-label={`${call}: ${prettyPhone(phone)}`}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 font-mono text-sm font-semibold text-white transition-colors duration-150 hover:bg-emerald-700"
          >
            <Phone aria-hidden className="h-4 w-4" />
            {prettyPhone(phone)}
          </a>
        ))}
      </div>
    </div>
  );
}

const TEXTAREA =
  "w-full resize-y rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition " +
  "placeholder:text-slate-400 hover:border-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/15 " +
  "dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:hover:border-slate-600 dark:focus:border-blue-400";

/** A finder leaves their contact; the owner of a phone reported lost is told, the admin always is. */
export default function FoundPhonePage() {
  const { t } = useApp();
  const f = t.app.found;
  const [form, setForm] = useState(EMPTY);
  const { contact, isLooking } = useOwnerContact(form.imei);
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
        body: JSON.stringify(form),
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
            {/* LOST and STOLEN phones show the owner's numbers here; contact is null for any other IMEI. */}
            {result.matched && contact ? (
              <div className="mx-auto max-w-md text-left">
                <ExtraPhone contact={contact} label={f.extraPhone} call={f.call} />
              </div>
            ) : (
              <p className="mx-auto mt-2 max-w-md text-sm text-slate-600 dark:text-slate-400">{result.matched ? f.matchedText : f.unmatchedText}</p>
            )}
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
            <BarcodeScanButton onDetected={(imeis) => imeis[0] && setForm((s) => ({ ...s, imei: imeis[0] }))} />
            {isLooking && (
              <p role="status" className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
                <Loader2 aria-hidden className="h-4 w-4 animate-spin" />
                {f.checking}
              </p>
            )}
            {contact && (
              <section
                aria-label={f.ownerTitle}
                className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-500/30 dark:bg-emerald-500/10"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                    <UserRound aria-hidden className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">{f.ownerTitle}</p>
                    <p className="truncate text-base font-bold text-slate-900 dark:text-white">{contact.name || "—"}</p>
                    {contact.device && <p className="text-xs text-slate-600 dark:text-slate-400">{contact.device}</p>}
                  </div>
                </div>
                <p className="mt-3 text-sm text-emerald-900 dark:text-emerald-200">{f.ownerHint}</p>
                <ExtraPhone contact={contact} label={f.extraPhone} call={f.call} />
              </section>
            )}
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

            <AuthError message={error ? f.errors[error.key] : null} nonce={error?.nonce ?? 0} />
            <SubmitButton isLoading={isSending} label={f.submit} loadingLabel={f.submit} icon={Send} />
          </form>
        )}
      </div>
    </div>
  );
}
