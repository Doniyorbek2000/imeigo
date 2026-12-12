"use client";

import { useSyncExternalStore } from "react";

// Not in TS's DOM lib: Chromium-only event that lets the page open the install dialog.
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

interface InstallState {
  event: InstallEvent | null;
  installed: boolean;
}

const SERVER_STATE: InstallState = { event: null, installed: false };
let state: InstallState = SERVER_STATE;
const listeners = new Set<() => void>();

function setState(next: InstallState) {
  state = next;
  listeners.forEach((l) => l());
}

// Module scope, so the event is kept even when it fires before the banner or the /install page mounts,
// and both share it (Chrome fires it once per page load).
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    setState({ ...state, event: e as InstallEvent });
  });
  window.addEventListener("appinstalled", () => setState({ event: null, installed: true }));
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** True when the page itself runs as the installed app. */
export function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    document.documentElement.classList.contains("native-app") // App Store / Play Store wrapper
  );
}

/** Chrome's deferred install dialog, shared by every component that offers installing. */
export function useInstallPrompt() {
  const current = useSyncExternalStore(subscribe, () => state, () => SERVER_STATE);
  const install = async (): Promise<boolean> => {
    if (!state.event) return false;
    await state.event.prompt();
    const { outcome } = await state.event.userChoice;
    setState({ event: null, installed: outcome === "accepted" });
    return outcome === "accepted";
  };
  return { canPrompt: current.event !== null, installed: current.installed, install };
}
