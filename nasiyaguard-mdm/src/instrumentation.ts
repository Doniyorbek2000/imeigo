const RETRY_INTERVAL_MS = 5 * 60 * 1000;

/** Next.js calls this once per server start: re-push failed IMEI registry syncs, lock overdue phones, send notices, renew Instagram tokens. */
export async function register() {
  // The import must sit inside this block so the edge bundle drops it (store.ts needs node's net/fs).
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { retryPendingSyncs } = await import("./lib/store");
    const { lockOverduePhones } = await import("./lib/auto-lock");
    const { refreshInstagramTokens } = await import("./lib/instagram");
    const { sendNotices } = await import("./lib/notices");
    // shortcut: in-process timer, fine for the single pm2 instance; use a cron/queue if scaled out.
    setInterval(() => {
      retryPendingSyncs().catch((err) => console.error("[registry-retry]", err));
      lockOverduePhones().catch((err) => console.error("[auto-lock]", err));
      refreshInstagramTokens().catch((err) => console.error("[instagram]", err));
      sendNotices().catch((err) => console.error("[notices]", err));
    }, RETRY_INTERVAL_MS).unref();
  }
}
