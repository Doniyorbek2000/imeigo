"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Search,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Smartphone,
  ChevronRight,
  X,
  Loader2,
  ScanLine,
  ScanBarcode,
} from "lucide-react";
import { useApp } from "./AppProvider";
import { RecentChecks, rememberCheck } from "./RecentChecks";
import { HeroIllustration } from "./HeroIllustration";
import { HomeSections } from "./HomeSections";
import { BarcodeScanButton } from "./BarcodeScanButton";
import { OPEN_SCANNER_EVENT } from "./AppTabBar";
import { isStandalone } from "./install/useInstallPrompt";
import { ImeiResultView } from "./ImeiResultView";
import { verdictCopy } from "./VerdictCard";
import { translatedPath } from "@/lib/site-paths";
import { parseOptionalSerial, validateImeiLuhn } from "@/lib/luhn";
import { deviceName } from "@/lib/device-name";
import type { ImeiLookupResponse, RiskVerdict } from "@/lib/imei-service";
import { SAMPLE_CLEAN_TEST_IMEIS, SEED_IMEI_RECORDS } from "@/lib/seed-data";

// Seed IMEIs are fake; production DB has no seed, so samples would mislead buyers.
const SHOW_SAMPLES = process.env.NODE_ENV !== "production";

const INPUT_CLASS =
  "w-full animate-fade-in rounded-xl border border-slate-300 bg-white py-4 pl-12 pr-4 font-mono text-lg font-semibold tracking-wider text-slate-900 outline-none transition placeholder:font-sans placeholder:text-base placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-500 hover:border-slate-400 focus:border-blue-600 focus:ring-4 focus:ring-blue-600/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-400 dark:focus:border-blue-400";

const VERDICT_RANK: Record<RiskVerdict, number> = { NOT_FOUND: 0, CLEAN: 1, PAID_OFF: 2, INSTALLMENT: 3, OVERDUE: 4, DANGER: 5 };

async function fetchImeiCheck(imei: string): Promise<ImeiLookupResponse> {
  const res = await fetch(`/api/imei/check?imei=${encodeURIComponent(imei)}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as ImeiLookupResponse;
}

export function ImeiCheckerClient() {
  const { t } = useApp();

  const [mode, setMode] = useState<"imei" | "serial">("imei");
  const [imeiInput, setImeiInput] = useState("");
  const [serialInput, setSerialInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ImeiLookupResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showHowToModal, setShowHowToModal] = useState(false);
  /** Every IMEI read in one scan (box label: IMEI1 + IMEI2) with its own verdict. */
  const [scanned, setScanned] = useState<Array<{ imei: string; verdict: RiskVerdict }> | null>(null);
  /** Bumped to open the camera: ?scan=1 on load, or the app tab bar "Skaner" tab. */
  const [scanRequest, setScanRequest] = useState(0);
  const [isCopied, setIsCopied] = useState(false);
  const resultRef = useRef<HTMLElement>(null);
  const verdictHeadingRef = useRef<HTMLHeadingElement>(null);
  const howToTriggerRef = useRef<HTMLButtonElement>(null);
  /** App: the open result has its own history entry, so the phone's back button returns to the form. */
  const hasResultEntry = useRef(false);

  useEffect(() => {
    if (result?.valid) {
      rememberCheck(result);
      if (isStandalone() && !hasResultEntry.current) {
        window.history.pushState(null, "");
        hasResultEntry.current = true;
      }
      resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      // Move focus to the verdict so keyboard and screen-reader users land on the answer.
      verdictHeadingRef.current?.focus({ preventScroll: true });
    }
  }, [result]);

  const closeResult = () => {
    // The popstate listener below clears the result, the same way as for the phone's back button.
    if (hasResultEntry.current) window.history.back();
    else setResult(null);
  };

  useEffect(() => {
    const onPop = () => {
      if (!hasResultEntry.current) return;
      hasResultEntry.current = false;
      setResult(null);
      setScanned(null);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const closeHowTo = () => {
    setShowHowToModal(false);
    howToTriggerRef.current?.focus();
  };

  useEffect(() => {
    if (!showHowToModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeHowTo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showHowToModal]);

  const luhnPreview = useMemo(() => validateImeiLuhn(imeiInput), [imeiInput]);
  const serialPreview = parseOptionalSerial(serialInput);
  const isSerialMode = mode === "serial";
  const canSubmit = isSerialMode
    ? serialPreview !== null && serialPreview !== "invalid"
    : luhnPreview.isValid;

  const sampleButtons = useMemo(
    () => [
      { label: "Clean (iPhone 12)", imei: SAMPLE_CLEAN_TEST_IMEIS[0] },
      { label: "Nasiya (iPhone 15 Pro Max)", imei: SEED_IMEI_RECORDS[0].imei },
      { label: "Stolen (iPhone 15 Pro)", imei: SEED_IMEI_RECORDS[4].imei },
      { label: "MDM Locked (14 Pro Max)", imei: SEED_IMEI_RECORDS[5].imei },
      { label: "Paid Off (iPhone 16 Pro)", imei: SEED_IMEI_RECORDS[8].imei },
    ],
    []
  );

  const runLookup = async (targetImei: string) => {
    const check = validateImeiLuhn(targetImei);
    if (!check.isValid) {
      setErrorMsg(t.hero.luhnInvalid);
      return;
    }
    setErrorMsg(null);
    setLoading(true);
    setScanned(null);
    try {
      setResult(await fetchImeiCheck(check.normalized));
    } catch {
      setErrorMsg(t.result.serverError);
    } finally {
      setLoading(false);
    }
  };

  /** Checks every scanned IMEI and shows the riskiest one: a store may have registered IMEI2 only. */
  const runScanLookup = async (imeis: string[]) => {
    setMode("imei");
    setImeiInput(imeis[0]);
    if (imeis.length < 2) return runLookup(imeis[0]);
    setErrorMsg(null);
    setLoading(true);
    try {
      const results = await Promise.all(imeis.map(fetchImeiCheck));
      const worst = results.reduce((a, b) => (VERDICT_RANK[b.verdict] > VERDICT_RANK[a.verdict] ? b : a));
      setImeiInput(worst.luhn.normalized);
      setResult(worst);
      setScanned(results.map((r) => ({ imei: r.luhn.normalized, verdict: r.verdict })));
    } catch {
      setErrorMsg(t.result.serverError);
    } finally {
      setLoading(false);
    }
  };

  const shareResult = async (data: ImeiLookupResponse) => {
    const url = `${window.location.origin}/?imei=${data.luhn.normalized}`;
    const verdictText = verdictCopy(t.result, data.verdict).badge;
    const device = deviceName(data.device) || data.luhn.normalized;
    const text = `${t.result.shareText}: ${device} — ${verdictText}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: t.result.shareText, text, url });
        return;
      }
      await navigator.clipboard.writeText(`${text}\n${url}`);
      setIsCopied(true);
      window.setTimeout(() => setIsCopied(false), 2000);
    } catch {
      // user closed the share sheet or clipboard is blocked: nothing to recover
    }
  };

  const runSerialLookup = async (rawSerial: string) => {
    const serial = parseOptionalSerial(rawSerial);
    if (serial === null || serial === "invalid") {
      setErrorMsg(t.hero.serialInvalid);
      return;
    }
    setErrorMsg(null);
    setLoading(true);
    setScanned(null);
    try {
      const res = await fetch(`/api/imei/check?serial=${encodeURIComponent(serial)}`);
      if (res.status === 404 || res.status === 400) {
        setResult(null);
        setErrorMsg(res.status === 404 ? t.hero.serialNotFound : t.hero.serialInvalid);
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setResult((await res.json()) as ImeiLookupResponse);
    } catch {
      setErrorMsg(t.result.serverError);
    } finally {
      setLoading(false);
    }
  };

  const switchMode = (next: "imei" | "serial") => {
    setMode(next);
    setErrorMsg(null);
  };

  // Read ?imei= from window, not useSearchParams: that hook forces a Suspense bailout and the
  // static HTML would hold only the fallback, leaving crawlers an empty page.
  useEffect(() => {
    // Inside the app "/" is AppHome, which forwards these params to /check: don't run the lookup twice.
    if (translatedPath(window.location.pathname, "uz") === "/" && isStandalone()) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("scan") === "1") setScanRequest((n) => n + 1);
    const paramImei = params.get("imei");
    if (paramImei) {
      setImeiInput(paramImei);
      const v = validateImeiLuhn(paramImei);
      if (v.isValid) {
        void runLookup(paramImei);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const open = () => {
      // The scanner lives in the form, which the app hides while a result is open.
      if (hasResultEntry.current) window.history.back();
      setScanRequest((n) => n + 1);
    };
    window.addEventListener(OPEN_SCANNER_EVENT, open);
    return () => window.removeEventListener(OPEN_SCANNER_EVENT, open);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void (isSerialMode ? runSerialLookup(serialInput) : runLookup(imeiInput));
  };

  const resetCheck = () => {
    closeResult();
    setScanned(null);
    setImeiInput("");
    setSerialInput("");
    setErrorMsg(null);
    // In the app the form is hidden until popstate, and the keyboard would cover the scan button.
    if (!isStandalone()) document.getElementById("imei-input")?.focus();
  };

  return (
    <div className="mx-auto max-w-7xl space-y-4 px-4 py-4 standalone:py-4 sm:space-y-6 sm:px-6 sm:py-12">
      {/* App home: the camera scanner is the first thing, as one big tap target. */}
      <section className={result ? "hidden" : "hidden standalone:block"}>
        {/* App-only heading: not an <h1>, so the website's server HTML keeps a single h1. */}
        <p role="heading" aria-level={1} className="sr-only">{t.hero.titleAccent}</p>
        <button
          type="button"
          onClick={() => setScanRequest((n) => n + 1)}
          className="group relative flex w-full flex-col items-center overflow-hidden rounded-3xl bg-gradient-to-br from-blue-600 to-blue-900 px-6 pb-6 pt-7 text-white transition-transform duration-150 active:scale-[0.98] focus-visible:outline-offset-4"
        >
          {/* Viewfinder: four corners around the barcode, one line sweeping through it. */}
          <span aria-hidden className="relative flex h-28 w-28 items-center justify-center">
            <span className="absolute left-0 top-0 h-6 w-6 rounded-tl-xl border-l-[3px] border-t-[3px] border-white" />
            <span className="absolute right-0 top-0 h-6 w-6 rounded-tr-xl border-r-[3px] border-t-[3px] border-white" />
            <span className="absolute bottom-0 left-0 h-6 w-6 rounded-bl-xl border-b-[3px] border-l-[3px] border-white" />
            <span className="absolute bottom-0 right-0 h-6 w-6 rounded-br-xl border-b-[3px] border-r-[3px] border-white" />
            <ScanBarcode className="h-14 w-14" strokeWidth={1.6} />
            <span className="absolute inset-x-3 top-3 h-0.5 animate-scan-sweep rounded-full bg-emerald-300 shadow-[0_0_12px_2px_rgb(95_213_157/0.7)]" />
          </span>
          <span className="mt-5 font-display text-2xl font-bold">{t.hero.appScanTitle}</span>
          <span className="mt-1 text-sm text-blue-100">{t.hero.appScanHint}</span>
        </button>
      </section>

      {/* Website hero: kit "IMEI Skanerlash" royal-blue action card */}
      <section className="relative overflow-hidden rounded-3xl bg-blue-600 p-5 text-white standalone:hidden sm:p-10">
        <div className="relative grid items-center gap-6 lg:grid-cols-[minmax(0,1fr)_16rem] lg:gap-8">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4">
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-950/25 px-3 py-1 text-xs font-semibold text-white standalone:hidden">
                <ShieldAlert aria-hidden="true" className="h-3.5 w-3.5" />
                {t.hero.badge}
              </span>

              <h1 className="mt-3 text-balance text-2xl font-bold leading-tight tracking-tight text-white standalone:mt-0 sm:text-4xl lg:text-5xl">
                {t.hero.title}
                <span className="block text-blue-100">{t.hero.titleAccent}</span>
              </h1>
            </div>

            {/* Kit's white scanner tile; the illustration takes its place on wide screens. */}
            <button
              type="button"
              onClick={() => setScanRequest((n) => n + 1)}
              aria-label={t.hero.scanBtn}
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white text-blue-600 transition-transform active:scale-95 focus-visible:outline-white lg:hidden"
            >
              <ScanLine aria-hidden="true" className="h-7 w-7" />
            </button>

            <div className="col-span-2">
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white sm:text-base">{t.hero.subtitle}</p>
              {/* Phones skip the chips: the IMEI field has to be on the first screen. */}
              <ul className="mt-5 hidden flex-wrap gap-2 sm:flex standalone:hidden">
                {t.home.trustChips.map((chip) => (
                  <li
                    key={chip}
                    className="inline-flex items-center gap-1.5 rounded-full bg-blue-950/25 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5" />
                    {chip}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className="hidden lg:block">
            <HeroIllustration />
          </div>
        </div>
      </section>

      {/* Check form: kit "Qo'lda kiritish" panel */}
      <section className={`rounded-3xl border border-slate-200 bg-white p-4 sm:p-6 dark:border-slate-800 dark:bg-slate-900 ${result ? "standalone:hidden" : ""}`}>
        <form onSubmit={handleSubmit}>
          <h2 className="mb-3 hidden text-sm font-bold text-slate-900 standalone:block dark:text-white">{t.hero.appTypeLabel}</h2>
          <div
            role="group"
            aria-label={`${t.hero.modeImei} / ${t.hero.modeSerial}`}
            className="grid w-full grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 sm:w-80 dark:bg-slate-800"
          >
            {(["imei", "serial"] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={mode === m}
                onClick={() => switchMode(m)}
                className={`min-h-11 rounded-lg px-4 text-sm font-semibold transition-colors ${
                  mode === m
                    ? "bg-blue-600 text-white"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                }`}
              >
                {m === "imei" ? t.hero.modeImei : t.hero.modeSerial}
              </button>
            ))}
          </div>

          <label htmlFor="imei-input" className="mt-4 block text-xs font-semibold text-slate-900 standalone:sr-only dark:text-white">
            {isSerialMode ? t.hero.modeSerial : t.result.imeiLabel}
          </label>
          <div className="mt-1.5 flex flex-col gap-3 standalone:mt-3 sm:flex-row">
            <div className="relative flex-1">
              <Smartphone
                aria-hidden="true"
                className="pointer-events-none absolute left-4 top-1/2 z-10 h-5 w-5 -translate-y-1/2 text-slate-500 dark:text-slate-400"
              />
              {isSerialMode ? (
                <input
                  key="serial"
                  id="imei-input"
                  type="text"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  aria-describedby="imei-feedback"
                  aria-invalid={Boolean(errorMsg) || serialPreview === "invalid"}
                  maxLength={24}
                  value={serialInput}
                  onChange={(e) => {
                    setSerialInput(e.target.value.toUpperCase().replace(/[^A-Z0-9\s-]/g, ""));
                    setErrorMsg(null);
                  }}
                  placeholder={t.hero.serialPlaceholder}
                  className={INPUT_CLASS}
                />
              ) : (
                <input
                  key="imei"
                  id="imei-input"
                  type="text"
                  autoComplete="off"
                  aria-describedby="imei-feedback"
                  aria-invalid={Boolean(errorMsg) || (luhnPreview.normalized.length === 15 && !luhnPreview.isValid)}
                  inputMode="numeric"
                  maxLength={19}
                  value={imeiInput}
                  onChange={(e) => {
                    const onlyDigitsAndSpaces = e.target.value.replace(/[^\d\s-]/g, "");
                    setImeiInput(onlyDigitsAndSpaces);
                    setErrorMsg(null);
                  }}
                  placeholder={t.hero.placeholder}
                  className={INPUT_CLASS}
                />
              )}
            </div>

            <button
              type="submit"
              disabled={loading || !canSubmit}
              aria-busy={loading}
              className={`inline-flex min-h-14 items-center justify-center gap-2 rounded-xl px-7 text-sm font-semibold transition active:scale-[0.99] ${
                loading
                  ? "cursor-wait bg-blue-600/80 text-white"
                  : "bg-blue-600 text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-600 dark:disabled:bg-slate-800 dark:disabled:text-slate-400"
              }`}
            >
              {loading ? (
                <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
              ) : (
                <Search aria-hidden="true" className="h-4 w-4" />
              )}
              {loading ? t.hero.checkingBtn : t.hero.checkBtn}
            </button>
          </div>

          {/* Live Luhn feedback (left) + digit counter (right), as in the kit */}
          <div className="mt-2 flex items-start justify-between gap-3 text-sm">
            <div id="imei-feedback" aria-live="polite" className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {isSerialMode ? (
                <span className="text-slate-600 dark:text-slate-400">{t.hero.serialHint}</span>
              ) : luhnPreview.normalized.length === 0 ? (
                <span className="text-slate-600 dark:text-slate-400">{t.hero.luhnIncomplete}</span>
              ) : luhnPreview.normalized.length < 15 ? (
                <span className="font-medium text-amber-700 dark:text-amber-400">
                  {t.hero.luhnIncomplete} ({luhnPreview.normalized.length}/15)
                </span>
              ) : luhnPreview.isValid ? (
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 aria-hidden="true" className="h-4 w-4" />
                  {t.hero.luhnValid}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 font-semibold text-rose-700 dark:text-rose-400">
                  <AlertTriangle aria-hidden="true" className="h-4 w-4" />
                  {t.hero.luhnInvalid}
                </span>
              )}
              {errorMsg && (
                <span role="alert" className="inline-flex items-center gap-1 font-semibold text-rose-700 dark:text-rose-400">
                  <AlertTriangle aria-hidden="true" className="h-4 w-4" />
                  {errorMsg}
                </span>
              )}
            </div>
            {!isSerialMode && (
              <span aria-hidden="true" className="shrink-0 font-mono text-xs font-medium tabular-nums text-slate-600 dark:text-slate-400">
                {luhnPreview.normalized.length}/15
              </span>
            )}
          </div>
          {!isSerialMode && (
            <p className="mt-1 text-xs text-slate-600 standalone:hidden dark:text-slate-400">{t.result.dualSimHint}</p>
          )}

          <div className="mt-4 flex flex-col gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:items-center dark:border-slate-800">
            <BarcodeScanButton
              openSignal={scanRequest}
              onDetected={(imeis) => void runScanLookup(imeis)}
              triggerClassName="standalone:hidden"
            />
            <button
              ref={howToTriggerRef}
              type="button"
              onClick={() => setShowHowToModal(true)}
              className="flex w-full items-center gap-3.5 rounded-2xl bg-slate-100 p-3 text-left transition-colors hover:bg-slate-200 active:bg-slate-200 sm:w-auto sm:pr-5 dark:bg-slate-800 dark:hover:bg-slate-700 dark:active:bg-slate-700"
            >
              {/* A dialler with the code typed in: the picture is the instruction. */}
              <span
                aria-hidden="true"
                className="flex h-14 w-[3.75rem] shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-blue-900 font-mono text-sm font-bold text-white"
              >
                *#06#
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-slate-900 dark:text-white">{t.hero.whereImei}</span>
                <span className="mt-0.5 block text-sm leading-snug text-slate-600 dark:text-slate-300">{t.hero.whereImeiHint}</span>
              </span>
              <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0 text-slate-500 dark:text-slate-400" />
            </button>
          </div>
        </form>

        {/* Quick demo sample chips (dev only) */}
        {SHOW_SAMPLES && (
          <div className="mt-4 border-t border-slate-200 pt-4 dark:border-slate-800">
            <div className="mb-2 text-xs font-semibold text-slate-600 dark:text-slate-400">{t.hero.quickSamples}</div>
            <div className="flex flex-wrap gap-2">
              {sampleButtons.map((s) => (
                <button
                  key={s.imei}
                  type="button"
                  onClick={() => {
                    setImeiInput(s.imei);
                    void runLookup(s.imei);
                  }}
                  className="min-h-9 rounded-full bg-slate-100 px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-blue-50 hover:text-blue-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Instant result: kit screen 5 */}
      {result && result.valid && (
        <section ref={resultRef} aria-labelledby="verdict-title" className="scroll-mt-24 animate-fade-in space-y-4 standalone:scroll-mt-4">
          <ImeiResultView
            result={result}
            scanned={scanned}
            isCopied={isCopied}
            headingRef={verdictHeadingRef}
            onShare={() => void shareResult(result)}
            onBack={closeResult}
            onReset={resetCheck}
          />
        </section>
      )}

      {/* App: checks made on this device, one tap to re-check */}
      {!result && (
        <RecentChecks
          className="hidden space-y-1 standalone:block"
          onPick={(imei) => {
            setMode("imei");
            setImeiInput(imei);
            void runLookup(imei);
          }}
        />
      )}

      {/* Explainer sections before the first check */}
      {!result && (
        <div className="standalone:hidden">
          <HomeSections />
        </div>
      )}

      {/* *#06# How-To Modal */}
      {showHowToModal && (
        <div
          className="fixed inset-0 z-50 flex animate-fade-in items-end justify-center bg-slate-950/60 p-0 sm:items-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeHowTo();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="howto-title"
            className="max-h-[calc(100dvh-2rem)] w-full max-w-md animate-fade-up overflow-y-auto overscroll-contain rounded-t-3xl border border-slate-200 bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:rounded-3xl sm:p-6 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 id="howto-title" className="text-lg font-semibold text-slate-900 dark:text-white">
                {t.howToModal.title}
              </h3>
              <button
                type="button"
                aria-label={t.howToModal.close}
                onClick={closeHowTo}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700 transition-colors hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <X aria-hidden="true" className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-2 text-sm">
              <div className="rounded-xl bg-blue-50 p-3.5 dark:bg-blue-500/10">
                <div className="font-semibold text-blue-900 dark:text-blue-200">{t.howToModal.step1Title}</div>
                <p className="mt-1 text-blue-800 dark:text-blue-300">{t.howToModal.step1Desc}</p>
              </div>
              <div className="rounded-xl bg-slate-100 p-3.5 dark:bg-slate-800">
                <div className="font-semibold text-slate-900 dark:text-white">{t.howToModal.step2Title}</div>
                <p className="mt-1 text-slate-600 dark:text-slate-300">{t.howToModal.step2Desc}</p>
              </div>
              <div className="rounded-xl bg-slate-100 p-3.5 dark:bg-slate-800">
                <div className="font-semibold text-slate-900 dark:text-white">{t.howToModal.step3Title}</div>
                <p className="mt-1 text-slate-600 dark:text-slate-300">{t.howToModal.step3Desc}</p>
              </div>
            </div>

            <button
              type="button"
              autoFocus
              onClick={closeHowTo}
              className="mt-5 min-h-12 w-full rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
            >
              {t.howToModal.close}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
