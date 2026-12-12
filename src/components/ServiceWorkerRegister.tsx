"use client";

import { useEffect } from "react";

/** Registers the offline fallback worker (public/sw.js). Production only: in dev it would mask HMR errors. */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch((err: unknown) => {
      console.warn("[sw] registration failed", err);
    });
  }, []);
  return null;
}
