"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { useApp } from "./AppProvider";
import { compareVersions, type AppReleases } from "@/lib/app-version";

/** The Capacitor bridge the store app injects into every page (no npm import: the site also runs in plain browsers). */
interface CapacitorBridge {
  getPlatform?: () => string;
  Plugins?: { App?: { getInfo?: () => Promise<{ version: string }> } };
}

// "Later" hides the prompt for this version until the app is opened again.
const LATER_KEY = "imego_update_later";

type Update = { version: string; force: boolean; storeUrl: string };

async function findUpdate(): Promise<Update | null> {
  const cap = (window as { Capacitor?: CapacitorBridge }).Capacitor;
  const platform = cap?.getPlatform?.();
  if ((platform !== "android" && platform !== "ios") || !cap?.Plugins?.App?.getInfo) return null;
  const [info, res] = await Promise.all([cap.Plugins.App.getInfo(), fetch("/api/app/version", { cache: "no-store" })]);
  if (!res.ok) return null;
  const latest = ((await res.json()) as AppReleases)[platform];
  if (!latest?.storeUrl || compareVersions(info.version, latest.version) >= 0) return null;
  return { version: latest.version, force: latest.force, storeUrl: latest.storeUrl };
}

/** Store app only: when Play Market / App Store has a newer version than the one installed, ask to update on start. */
export function AppUpdatePrompt() {
  const { t } = useApp();
  const [update, setUpdate] = useState<Update | null>(null);

  useEffect(() => {
    if (!document.documentElement.classList.contains("native-app")) return;
    findUpdate()
      .then((u) => {
        if (!u) return;
        if (!u.force && sessionStorage.getItem(LATER_KEY) === u.version) return;
        setUpdate(u);
      })
      .catch(() => {
        // Offline or an old bridge: the prompt is a courtesy, the app keeps working.
      });
  }, []);

  if (!update) return null;

  const later = () => {
    sessionStorage.setItem(LATER_KEY, update.version);
    setUpdate(null);
  };
  const text = (update.force ? t.appUpdate.forceText : t.appUpdate.text).replace("{version}", update.version);

  return (
    <div className="fixed inset-0 z-60 flex items-end justify-center bg-slate-950/60 p-3 backdrop-blur-sm sm:items-center">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="app-update-title"
        aria-describedby="app-update-text"
        className="w-full max-w-sm animate-fade-up rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
        style={{ marginBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-600 text-white">
          <Download aria-hidden className="h-6 w-6" />
        </div>
        <h2 id="app-update-title" className="mt-3 text-lg font-bold text-slate-900 dark:text-white">
          {t.appUpdate.title}
        </h2>
        <p id="app-update-text" className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {text}
        </p>
        <a
          href={update.storeUrl}
          autoFocus
          className="mt-4 flex min-h-12 w-full items-center justify-center rounded-xl bg-blue-600 text-sm font-bold text-white hover:bg-blue-700"
        >
          {t.appUpdate.button}
        </a>
        {!update.force && (
          <button
            type="button"
            onClick={later}
            className="mt-2 min-h-11 w-full rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            {t.appUpdate.later}
          </button>
        )}
      </div>
    </div>
  );
}
