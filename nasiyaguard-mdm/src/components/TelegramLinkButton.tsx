"use client";

import { useState } from "react";
import { Loader2, Send } from "lucide-react";
import { BASE_PATH } from "@/lib/base-path";

/** Opens the IMEGO bot with a one-time link that binds this panel user (debtors, lock/unlock, payments in Telegram). */
export function TelegramLinkButton() {
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const connect = async () => {
    setIsBusy(true);
    setError(null);
    try {
      const res = await fetch(`${BASE_PATH}/api/auth/telegram-link`, { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!res.ok || !data.url) throw new Error(data.error || "Telegram havolasini olib bo'lmadi");
      window.location.href = data.url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Xatolik");
      setIsBusy(false);
    }
  };

  return (
    <span className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={connect}
        disabled={isBusy}
        className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink transition-colors hover:bg-surface-2 disabled:opacity-60"
      >
        {isBusy ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <Send aria-hidden className="h-4 w-4" />}
        Telegram bot
      </button>
      {error && <span role="alert" className="text-xs text-bad">{error}</span>}
    </span>
  );
}
