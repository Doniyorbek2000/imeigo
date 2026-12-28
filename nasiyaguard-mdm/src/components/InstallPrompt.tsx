"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Download, X } from "lucide-react";

// Not in TS's DOM lib: Chromium-only event that lets the page trigger the install dialog.
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

const DISMISS_KEY = "nasiyaguard_install_dismissed";

function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/** iPhone/iPad Safari: no install event, so we show the Share > Add to Home Screen steps instead. */
function isIosSafari(): boolean {
  const ua = navigator.userAgent;
  const isIos = /iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
  return isIos && !/CriOS|FxiOS|EdgiOS/.test(ua);
}

/** Mobile-only banner offering to install the store panel as an app (Android prompt, iOS instructions). */
export function InstallPrompt() {
  const pathname = usePathname();
  const [installEvent, setInstallEvent] = useState<InstallEvent | null>(null);
  const [showIosHint, setShowIosHint] = useState(false);
  const [isDismissed, setIsDismissed] = useState(true);

  useEffect(() => {
    if (isStandalone()) return;
    try {
      if (localStorage.getItem(DISMISS_KEY)) return;
    } catch {
      // storage blocked (private mode): still offer install
    }
    setIsDismissed(false);
    setShowIosHint(isIosSafari());
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as InstallEvent);
    };
    const onInstalled = () => setIsDismissed(true);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const dismiss = () => {
    setIsDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // storage blocked: banner returns next visit, acceptable
    }
  };

  const install = async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    const { outcome } = await installEvent.userChoice;
    setInstallEvent(null);
    if (outcome === "accepted") setIsDismissed(true);
  };

  // A shop's customer has no use for the panel, and the banner covered the request form's button.
  if (/^\/(lead|contract)\//.test(pathname) || isDismissed || (!installEvent && !showIosHint)) return null;

  return (
    <aside
      aria-label="Panelni ilova sifatida o'rnatish"
      className="sticky bottom-3 z-40 mx-3 mt-3 rounded-3xl border border-line bg-surface p-4 shadow-2xl sm:hidden"
      style={{ marginBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent text-white">
          <Download aria-hidden className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-ink">NasiyaGuard panelini o&apos;rnating</p>
          <p className="mt-0.5 text-xs leading-4 text-muted">
            {installEvent
              ? "Qurilmalar va to'lovlarni bosh ekrandan bir bosishda boshqaring."
              : "Safari pastidagi «Ulashish» tugmasini bosing, so'ng «Bosh ekranga qo'shish» ni tanlang."}
          </p>
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Yopish"
          className="-mr-2 -mt-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted hover:bg-surface-2 hover:text-ink"
        >
          <X aria-hidden className="h-5 w-5" />
        </button>
      </div>
      {installEvent && (
        <button
          type="button"
          onClick={() => void install()}
          className="btn-primary mt-3 w-full"
        >
          O&apos;rnatish
        </button>
      )}
    </aside>
  );
}
