"use client";

import { useSyncExternalStore } from "react";
import { WifiOff } from "lucide-react";
import { useApp } from "./AppProvider";
import { isInstalledApp } from "./ServiceWorkerRegister";

const subscribe = (onChange: () => void) => {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
};

/** In the installed app, says so while offline: public/app-sw.js then serves the saved screens and data. */
export function OfflineBanner() {
  const { t } = useApp();
  const isHidden = useSyncExternalStore(subscribe, () => navigator.onLine || !isInstalledApp(), () => true);
  if (isHidden) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-0 top-0 z-50 flex items-center justify-center gap-2 bg-amber-400 px-4 pb-1.5 pt-[calc(env(safe-area-inset-top)+0.375rem)] text-center text-xs font-semibold text-amber-950"
    >
      <WifiOff aria-hidden className="h-4 w-4 shrink-0" />
      {t.nav.offline}
    </div>
  );
}
