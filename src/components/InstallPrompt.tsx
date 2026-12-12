"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Download, Share, X } from "lucide-react";
import { useApp } from "./AppProvider";
import { isStandalone, useInstallPrompt } from "./install/useInstallPrompt";
import { isInAppBrowser, isIosBrowser } from "@/lib/install-detect";

const DISMISS_KEY = "imei_uz_install_dismissed";
// Chrome may fire its install event a moment after load; wait before falling back to the guide link.
const GUIDE_FALLBACK_DELAY_MS = 2500;

type Variant = "prompt" | "ios" | "guide";

/** Mobile-only banner offering to install the site as an app (Android dialog, iOS steps, else the /install guide). */
export function InstallPrompt() {
  const { t } = useApp();
  const pathname = usePathname();
  const { canPrompt, installed, install } = useInstallPrompt();
  const [fallback, setFallback] = useState<Exclude<Variant, "prompt"> | null>(null);
  const [isDismissed, setIsDismissed] = useState(true);
  const [inApp, setInApp] = useState(false);

  useEffect(() => {
    if (isStandalone()) return;
    try {
      if (localStorage.getItem(DISMISS_KEY)) return;
    } catch {
      // storage blocked (private mode): still offer install
    }
    setIsDismissed(false);
    const ua = navigator.userAgent;
    setInApp(isInAppBrowser(ua));
    if (isIosBrowser(ua, navigator.maxTouchPoints)) {
      setFallback("ios");
      return;
    }
    const timer = window.setTimeout(() => setFallback("guide"), GUIDE_FALLBACK_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, []);

  const dismiss = () => {
    setIsDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // storage blocked: banner returns next visit, acceptable
    }
  };

  const variant: Variant | null = canPrompt ? "prompt" : fallback;
  if (isDismissed || installed || !variant || pathname === "/install") return null;

  const text = variant === "prompt" ? t.install.desc : variant === "ios" ? t.install.iosHint : inApp ? t.install.inAppDetected : t.install.desc;

  return (
    <aside
      aria-label={t.install.title}
      className="fixed inset-x-3 bottom-3 z-40 animate-fade-up rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl sm:hidden dark:border-slate-700 dark:bg-slate-900"
      style={{ marginBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white">
          <Download aria-hidden className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-slate-900 dark:text-white">{t.install.title}</p>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
            {text}
            {variant === "ios" && <Share aria-hidden className="ml-1 inline h-4 w-4 align-text-bottom text-blue-600 dark:text-blue-400" />}
          </p>
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label={t.install.dismiss}
          className="-mr-2 -mt-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <X aria-hidden className="h-5 w-5" />
        </button>
      </div>
      {variant === "prompt" ? (
        <button
          type="button"
          onClick={() => void install()}
          className="mt-3 min-h-11 w-full rounded-xl bg-blue-600 text-sm font-bold text-white hover:bg-blue-700"
        >
          {t.install.button}
        </button>
      ) : (
        <Link
          href="/install"
          className="mt-3 flex min-h-11 w-full items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-sm font-bold text-blue-700 hover:bg-blue-100 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300"
        >
          {t.install.guideLink}
        </Link>
      )}
    </aside>
  );
}
