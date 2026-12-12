"use client";

import React, { useEffect, useState } from "react";
import { ShieldCheck, Lock, Terminal, Play, Copy, Check, Building2, Loader2, KeyRound } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { validateImeiLuhn } from "@/lib/luhn";
import { SEED_IMEI_RECORDS, SAMPLE_CLEAN_TEST_IMEIS } from "@/lib/seed-data";

// Sandbox keys and seed IMEIs exist only outside production (see lib/zero-pii.ts); in production
// partners type their own key, otherwise every sandbox call would 401 against fake data.
const IS_SANDBOX = process.env.NODE_ENV !== "production";
const SANDBOX_KEYS = [
  { value: "ng-partner-a-sandbox-key", label: "Partner A Sandbox Key" },
  { value: "ng-partner-b-sandbox-key", label: "Partner B Sandbox Key" },
  { value: "ng-partner-c-sandbox-key", label: "Partner C Sandbox Key" },
];
const FEATURE_ICONS = [
  { Icon: Lock, tone: "text-emerald-600 dark:text-emerald-400" },
  { Icon: ShieldCheck, tone: "text-sky-600 dark:text-sky-400" },
  { Icon: Terminal, tone: "text-amber-600 dark:text-amber-400" },
];
const COPIED_RESET_MS = 1500;

const CONTROL =
  "w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 shadow-sm outline-none transition " +
  "hover:border-slate-400 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/15 dark:border-slate-700 dark:bg-slate-900 " +
  "dark:text-white dark:hover:border-slate-600 dark:focus:border-blue-400";

async function sha256Browser(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export default function B2bApiPage() {
  const { t } = useApp();
  const b = t.b2b;
  const [imei, setImei] = useState(IS_SANDBOX ? SEED_IMEI_RECORDS[0].imei : "");
  const [apiKey, setApiKey] = useState(IS_SANDBOX ? SANDBOX_KEYS[0].value : "");
  const [hashPreview, setHashPreview] = useState("");
  const [response, setResponse] = useState<{ ok: boolean; json: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [origin, setOrigin] = useState("");

  useEffect(() => setOrigin(window.location.origin), []);

  const imeiCheck = validateImeiLuhn(imei);
  const canRun = imeiCheck.isValid && apiKey.trim().length > 0 && !loading;

  const runTest = async (targetImei: string) => {
    const check = validateImeiLuhn(targetImei);
    if (!check.isValid) {
      setError(t.hero.luhnInvalid);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const hash = await sha256Browser(check.normalized);
      setHashPreview(hash);
      const res = await fetch("/api/v1/zero-pii/check", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-api-key": apiKey.trim() },
        body: JSON.stringify({ imeiHash: hash }),
      });
      const data = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
      setResponse({ ok: res.ok, json: JSON.stringify(data, null, 2) });
    } catch {
      setResponse(null);
      setError(b.requestFailed);
    } finally {
      setLoading(false);
    }
  };

  const runPreset = (presetImei: string) => {
    setImei(presetImei);
    void runTest(presetImei);
  };

  // Never echo a real partner key into a copyable snippet.
  const keyInSnippet = IS_SANDBOX ? apiKey : "<YOUR_API_KEY>";
  const curlSnippet = `curl -X POST "${origin}/api/v1/zero-pii/check" \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: ${keyInSnippet}" \\
  -d '{"imeiHash": "${hashPreview || "<sha256_of_15_digit_imei>"}"}'`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(curlSnippet);
      setCopied(true);
      setTimeout(() => setCopied(false), COPIED_RESET_MS);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-200/50 sm:p-8 dark:border-slate-800 dark:bg-slate-900 dark:shadow-none">
        <div className="inline-flex items-center gap-2 rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-bold text-sky-800 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-300">
          <Building2 aria-hidden className="h-3.5 w-3.5" />
          {b.badge}
        </div>

        <h1 className="mt-4 text-balance text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
          {b.title}
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {b.introBefore}{" "}
          <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800 dark:bg-slate-800 dark:text-slate-200">
            SHA-256(IMEI)
          </code>{" "}
          {b.introAfter}
        </p>

        <ul className="mt-6 grid gap-4 md:grid-cols-3">
          {b.features.map((f, i) => {
            const { Icon, tone } = FEATURE_ICONS[i] ?? FEATURE_ICONS[0];
            return (
              <li key={f.title} className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
                <Icon aria-hidden className={`h-5 w-5 ${tone}`} />
                <h2 className="mt-2 text-sm font-bold text-slate-900 dark:text-white">{f.title}</h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">{f.desc}</p>
              </li>
            );
          })}
        </ul>

        {/* Live API Sandbox */}
        <section aria-labelledby="sandbox-title" className="mt-8 rounded-2xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-800 dark:bg-slate-950">
          <h2 id="sandbox-title" className="text-base font-bold text-slate-900 dark:text-white">
            {b.sandboxTitle}
          </h2>

          {IS_SANDBOX && (
            <div className="mt-3 flex flex-wrap gap-2">
              {[
                { label: b.presetInstallment, imei: SEED_IMEI_RECORDS[0].imei, dot: "bg-amber-500", tone: "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200" },
                { label: b.presetBlocked, imei: SEED_IMEI_RECORDS[4].imei, dot: "bg-rose-500", tone: "border-rose-300 bg-rose-50 text-rose-900 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200" },
                { label: b.presetClean, imei: SAMPLE_CLEAN_TEST_IMEIS[0], dot: "bg-emerald-500", tone: "border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200" },
              ].map((preset) => (
                <button
                  key={preset.imei}
                  type="button"
                  disabled={loading}
                  onClick={() => runPreset(preset.imei)}
                  className={`inline-flex min-h-9 items-center gap-2 rounded-lg border px-3 text-xs font-semibold transition-colors disabled:cursor-wait ${preset.tone}`}
                >
                  <span aria-hidden className={`h-2 w-2 rounded-full ${preset.dot}`} />
                  {preset.label}
                </button>
              ))}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runTest(imei);
            }}
            className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end"
          >
            <div>
              <label htmlFor="b2b-imei" className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                IMEI
              </label>
              <input
                id="b2b-imei"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={imei}
                onChange={(e) => setImei(e.target.value.replace(/\D/g, ""))}
                maxLength={15}
                placeholder={b.imeiPlaceholder}
                className={`${CONTROL} font-mono tracking-wider placeholder:font-sans placeholder:tracking-normal`}
              />
            </div>
            <div>
              <label htmlFor="b2b-key" className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {b.keyLabel}
              </label>
              {IS_SANDBOX ? (
                <select id="b2b-key" value={apiKey} onChange={(e) => setApiKey(e.target.value)} className={CONTROL}>
                  {SANDBOX_KEYS.map((k) => (
                    <option key={k.value} value={k.value}>
                      {k.label}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id="b2b-key"
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder={b.keyPlaceholder}
                  aria-describedby="b2b-key-note"
                  className={`${CONTROL} font-mono`}
                />
              )}
            </div>
            <button
              type="submit"
              disabled={!canRun}
              aria-busy={loading}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 text-sm font-bold text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-600 disabled:shadow-none dark:disabled:bg-slate-800 dark:disabled:text-slate-400"
            >
              {loading ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <Play aria-hidden className="h-4 w-4" />}
              {loading ? b.running : b.runBtn}
            </button>
          </form>

          {!IS_SANDBOX && (
            <p id="b2b-key-note" className="mt-2 flex items-start gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <KeyRound aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              {b.keyNote}
            </p>
          )}

          {error && (
            <p role="alert" className="mt-3 text-sm font-semibold text-rose-600 dark:text-rose-400">
              {error}
            </p>
          )}

          {hashPreview && (
            <div className="mt-4 break-all rounded-xl border border-slate-200 bg-white p-3 font-mono text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
              <span className="font-bold text-slate-900 dark:text-white">SHA-256(IMEI): </span>
              {hashPreview}
            </div>
          )}

          {response && (
            <pre
              aria-live="polite"
              className={`mt-3 overflow-x-auto rounded-xl bg-slate-900 p-4 font-mono text-xs ${response.ok ? "text-emerald-300" : "text-rose-300"}`}
            >
              {response.json}
            </pre>
          )}

          <div className="mt-5">
            <div className="mb-1.5 flex items-center justify-between gap-3 text-xs font-semibold text-slate-600 dark:text-slate-400">
              <span>{b.curlTitle}</span>
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex min-h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-slate-300 px-2.5 text-[11px] transition-colors hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                {copied ? <Check aria-hidden className="h-3 w-3 text-emerald-600" /> : <Copy aria-hidden className="h-3 w-3" />}
                <span aria-live="polite">{copied ? b.copied : b.copy}</span>
              </button>
            </div>
            <pre className="overflow-x-auto rounded-xl bg-slate-900 p-4 font-mono text-[11px] leading-relaxed text-sky-300">
              {curlSnippet}
            </pre>
          </div>
        </section>
      </div>
    </div>
  );
}
