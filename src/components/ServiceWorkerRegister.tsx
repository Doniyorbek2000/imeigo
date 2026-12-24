"use client";

import { useEffect } from "react";

/** The installed app (store wrapper sets .native-app, or an installed PWA), not a browser tab. */
export const isInstalledApp = () =>
  document.documentElement.classList.contains("native-app") || matchMedia("(display-mode: standalone)").matches;

/**
 * Registers the offline worker: the full offline app (public/app-sw.js) inside the installed app, the offline page
 * only (public/sw.js) on the website. Production only: in dev it would mask HMR errors.
 */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register(isInstalledApp() ? "/app-sw.js" : "/sw.js").catch((err: unknown) => {
      console.warn("[sw] registration failed", err);
    });
  }, []);
  return null;
}
