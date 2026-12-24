"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** @capacitor/push-notifications as the store app's bridge exposes it (no npm import: the site also runs in browsers). */
interface PushPlugin {
  checkPermissions: () => Promise<{ receive: string }>;
  requestPermissions: () => Promise<{ receive: string }>;
  register: () => Promise<void>;
  createChannel?: (channel: { id: string; name: string; importance: number }) => Promise<void>;
  addListener: (event: string, cb: (data: { value?: string }) => void) => Promise<{ remove: () => Promise<void> }>;
}
interface CapacitorBridge {
  getPlatform?: () => string;
  Plugins?: { PushNotifications?: PushPlugin };
}

const TOKEN_KEY = "imego_push_token";
// Set once this app session has sent its token for the signed-in user; cleared on sign-out.
const DONE_KEY = "imego_push_done";
const IMPORTANCE_HIGH = 4;

function bridge(): { push: PushPlugin; platform: string } | null {
  const cap = (window as { Capacitor?: CapacitorBridge }).Capacitor;
  const platform = cap?.getPlatform?.();
  const push = cap?.Plugins?.PushNotifications;
  // Android only for now: iOS needs an APNs key first. Older app builds have no push plugin.
  return platform === "android" && push ? { push, platform } : null;
}

async function register(): Promise<void> {
  const b = bridge();
  if (!b) return;
  const me = (await (await fetch("/api/auth/me", { cache: "no-store" })).json()) as { session: unknown };
  if (!me.session) return;
  let { receive } = await b.push.checkPermissions();
  if (receive.startsWith("prompt")) ({ receive } = await b.push.requestPermissions());
  if (receive !== "granted") {
    sessionStorage.setItem(DONE_KEY, "1"); // denied: do not ask again on every page
    return;
  }
  await b.push.createChannel?.({ id: "imego", name: "IMEGO", importance: IMPORTANCE_HIGH });
  const handle = await b.push.addListener("registration", ({ value }) => {
    void handle.remove();
    if (!value) return;
    localStorage.setItem(TOKEN_KEY, value);
    void fetch("/api/push", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: value, platform: b.platform }),
    }).then((res) => res.ok && sessionStorage.setItem(DONE_KEY, "1"));
  });
  await b.push.register();
}

/** Call before the sign-out request: this phone stops getting the account's pushes. */
export async function unregisterPush(): Promise<void> {
  sessionStorage.removeItem(DONE_KEY);
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) return;
  await fetch("/api/push", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token }),
  }).catch(() => undefined);
}

/** Store app: after sign-in, asks for notification permission and saves this phone's push token. */
export function PushRegister() {
  const pathname = usePathname();
  useEffect(() => {
    // Re-checked on navigation, so a sign-in on any page registers without a reload.
    if (!document.documentElement.classList.contains("native-app") || sessionStorage.getItem(DONE_KEY)) return;
    register().catch(() => {
      // Offline or a denied permission: pushes are a courtesy, Telegram and the app still work.
    });
  }, [pathname]);
  return null;
}
