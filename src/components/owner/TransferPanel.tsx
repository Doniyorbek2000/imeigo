"use client";

import { useState } from "react";
import { ArrowRightLeft, KeyRound, Send } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { AuthError, AuthField, SubmitButton } from "@/components/auth/AuthFields";
import type { OwnerErrorKey } from "./api";

/**
 * Shown when the IMEI being added belongs to another account: the buyer sends the old owner an SMS code,
 * gets it from them, and the phone moves to the buyer (src/app/api/my-phones/transfer).
 */
export function TransferPanel({ imei, price, onDone }: { imei: string; price: number; onDone: () => Promise<void> }) {
  const { t } = useApp();
  const m = t.myPhones;
  const [masked, setMasked] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<{ message: string; nonce: number } | null>(null);

  const call = async (body: Record<string, string>): Promise<{ masked?: string } | null> => {
    setIsBusy(true);
    try {
      const res = await fetch("/api/my-phones/transfer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imei, ...body }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; masked?: string };
      if (res.ok) {
        setError(null);
        return data;
      }
      const key = (res.status === 401 ? "INVALID_LOGIN" : data.error ?? "GENERIC") as OwnerErrorKey;
      const message = key === "REPORT_OPEN" ? m.transfer.reportOpen : (m.errors[key] ?? m.errors.GENERIC);
      setError((prev) => ({ message, nonce: (prev?.nonce ?? 0) + 1 }));
      return null;
    } catch {
      setError((prev) => ({ message: m.errors.GENERIC, nonce: (prev?.nonce ?? 0) + 1 }));
      return null;
    } finally {
      setIsBusy(false);
    }
  };

  const send = async () => {
    const data = await call({ action: "send" });
    if (data?.masked) setMasked(data.masked);
  };

  const confirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (await call({ action: "confirm", code })) await onDone();
  };

  return (
    <div role="region" aria-labelledby="transfer-title" className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-500/40 dark:bg-amber-950/30">
      <h3 id="transfer-title" className="flex items-center gap-2 text-sm font-bold text-amber-950 dark:text-amber-100">
        <ArrowRightLeft aria-hidden className="h-4 w-4 shrink-0" />
        {m.transfer.ownedTitle}
      </h3>
      <p className="text-sm leading-5 text-amber-950/80 dark:text-amber-100/80">{m.transfer.ownedText}</p>
      {price > 0 && (
        <p className="text-sm font-semibold text-amber-950 dark:text-amber-100">
          {m.transfer.priceNote.replace("{price}", price.toLocaleString("ru-RU"))}
        </p>
      )}

      {masked && (
        <form onSubmit={confirm} className="space-y-3">
          <p aria-live="polite" className="text-sm text-slate-800 dark:text-slate-200">
            {m.transfer.sentTo.replace("{masked}", masked)}
          </p>
          <AuthField
            label={m.transfer.codeLabel}
            icon={KeyRound}
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            className="[&_input]:font-mono [&_input]:tracking-[0.3em]"
          />
          <SubmitButton isLoading={isBusy} label={m.transfer.confirmBtn} loadingLabel={m.loading} icon={ArrowRightLeft} />
        </form>
      )}

      <AuthError message={error?.message ?? null} nonce={error?.nonce ?? 0} />
      <button
        type="button"
        onClick={send}
        disabled={isBusy}
        className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-amber-400 bg-white px-4 text-sm font-semibold text-amber-950 transition-colors hover:bg-amber-100 disabled:opacity-60 dark:border-amber-500/50 dark:bg-amber-950/40 dark:text-amber-100 dark:hover:bg-amber-900/40"
      >
        <Send aria-hidden className="h-4 w-4" />
        {masked ? m.resendCode : m.transfer.sendBtn}
      </button>
    </div>
  );
}
