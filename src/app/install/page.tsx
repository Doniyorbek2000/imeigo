"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Check, Copy, Download, RefreshCw, Smartphone } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { PLAY_STORE_URL } from "@/lib/seo";
import { isStandalone, useInstallPrompt } from "@/components/install/useInstallPrompt";
import { detectPlatform, isInAppBrowser, type InstallPlatform } from "@/lib/install-detect";

interface Device {
  platform: InstallPlatform;
  inApp: boolean;
  standalone: boolean;
}

const CARD = "rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900";

/** Step-by-step install guide that adapts to the visitor's phone and browser. */
export default function InstallPage() {
  const { t } = useApp();
  const i = t.install;
  const { canPrompt, installed, install } = useInstallPrompt();
  const [device, setDevice] = useState<Device | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const ua = navigator.userAgent;
    setDevice({ platform: detectPlatform(ua, navigator.maxTouchPoints), inApp: isInAppBrowser(ua), standalone: isStandalone() });
  }, []);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopied(true);
    } catch {
      setCopied(false); // clipboard blocked: the address is shown on screen to copy by hand
    }
  };

  const guides = [
    { key: "android" as const, title: i.androidTitle, steps: i.androidSteps },
    { key: "ios" as const, title: i.iosTitle, steps: i.iosSteps },
  ].sort((a, b) => Number(b.key === device?.platform) - Number(a.key === device?.platform));

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
      <header className="mb-6">
        <h1 className="flex items-center gap-2 text-2xl font-extrabold text-slate-900 sm:text-3xl dark:text-white">
          <Smartphone aria-hidden className="h-7 w-7 text-blue-600 dark:text-blue-400" />
          {i.pageTitle}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{i.pageIntro}</p>
      </header>

      <div className="space-y-4">
        {device?.standalone || installed ? (
          <section role="status" className="flex gap-3 rounded-3xl border border-emerald-200 bg-emerald-50 p-5 dark:border-emerald-500/30 dark:bg-emerald-500/10">
            <Check aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <div>
              <h2 className="font-bold text-emerald-900 dark:text-emerald-200">{i.installedTitle}</h2>
              <p className="mt-1 text-sm text-emerald-800 dark:text-emerald-300">{i.installedText}</p>
            </div>
          </section>
        ) : device?.inApp ? (
          <section role="alert" className="rounded-3xl border border-amber-200 bg-amber-50 p-5 dark:border-amber-500/30 dark:bg-amber-500/10">
            <p className="flex gap-3 text-sm font-semibold text-amber-900 dark:text-amber-200">
              <AlertTriangle aria-hidden className="mt-0.5 h-5 w-5 shrink-0" />
              {i.inAppDetected}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <code className="select-all rounded-lg bg-white px-3 py-2 text-sm text-slate-900 dark:bg-slate-950 dark:text-white">
                {typeof window === "undefined" ? "" : window.location.origin}
              </code>
              <button
                type="button"
                onClick={() => void copyLink()}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-amber-600 px-4 text-sm font-bold text-white hover:bg-amber-700"
              >
                {copied ? <Check aria-hidden className="h-4 w-4" /> : <Copy aria-hidden className="h-4 w-4" />}
                {copied ? i.copied : i.copyLink}
              </button>
            </div>
          </section>
        ) : canPrompt ? (
          <section className="rounded-3xl border border-blue-200 bg-blue-50 p-5 dark:border-blue-500/30 dark:bg-blue-500/10">
            <h2 className="font-bold text-blue-900 dark:text-blue-200">{i.readyTitle}</h2>
            <button
              type="button"
              onClick={() => void install()}
              className="mt-3 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 text-base font-bold text-white hover:bg-blue-700 sm:w-auto sm:px-8"
            >
              <Download aria-hidden className="h-5 w-5" />
              {i.button}
            </button>
          </section>
        ) : null}

        {device?.platform !== "ios" && !device?.standalone && (
          <section className={`${CARD} sm:flex sm:items-center sm:justify-between sm:gap-6`}>
            <div>
              <h2 className="font-bold text-slate-900 dark:text-white">Google Play</h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{i.playText}</p>
            </div>
            <a
              href={PLAY_STORE_URL}
              className="mt-4 inline-flex min-h-12 w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 text-sm font-bold text-white hover:bg-blue-700 sm:mt-0 sm:w-auto"
            >
              <Download aria-hidden className="h-5 w-5" />
              {i.playButton}
            </a>
          </section>
        )}

        {guides.map((g) => (
          <section key={g.key} className={CARD}>
            <h2 className="flex flex-wrap items-center gap-2 font-bold text-slate-900 dark:text-white">
              {g.title}
              {device?.platform === g.key && (
                <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-bold text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">
                  {i.yourDevice}
                </span>
              )}
            </h2>
            <ol className="mt-3 space-y-2.5">
              {g.steps.map((step, n) => (
                <li key={step} className="flex gap-3 text-sm text-slate-700 dark:text-slate-300">
                  <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white dark:bg-white dark:text-slate-900">
                    {n + 1}
                  </span>
                  <span className="pt-0.5">{step}</span>
                </li>
              ))}
            </ol>
          </section>
        ))}

        {!device?.inApp && (
          <section className={CARD}>
            <h2 className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
              <AlertTriangle aria-hidden className="h-5 w-5 text-amber-500" />
              {i.inAppTitle}
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{i.inAppText}</p>
          </section>
        )}

        <section className={CARD}>
          <h2 className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
            <RefreshCw aria-hidden className="h-5 w-5 text-emerald-500" />
            {i.updateTitle}
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{i.updateText}</p>
        </section>
      </div>
    </div>
  );
}
