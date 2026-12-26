"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, FileText, Loader2 } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import type { BuyerContract } from "@/lib/telegram/mdm-client";
import { CARD, CTA, TILE, TONE } from "./styles";

const CODE_LENGTH = 4;

/** Installment contracts waiting for this person's signature, and the signed ones. Renders nothing for people without one. */
export function ContractsPanel() {
  const { t } = useApp();
  const m = t.myPhones.contracts;
  const [items, setItems] = useState<BuyerContract[]>([]);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/my-contracts", { cache: "no-store" });
      if (res.ok) setItems(((await res.json()) as { contracts?: BuyerContract[] }).contracts ?? []);
    } catch {
      // Offline: the next visit loads it.
    }
  }, []);
  useEffect(() => void load(), [load]);

  if (items.length === 0) return null;
  return (
    <section aria-labelledby="contracts-title" className="space-y-3">
      <h2 id="contracts-title" className="flex items-center gap-3 font-display text-lg font-extrabold text-slate-900 dark:text-white">
        <span aria-hidden className={`${TILE} ${TONE.blue}`}><FileText className="h-5 w-5" /></span>
        {m.title}
      </h2>
      <ul className="space-y-3">
        {/* The hash in the key: a rewritten contract starts over with "I have read it" unticked. */}
        {items.map((c) => <ContractCard key={`${c.id}:${c.textHash}`} c={c} onChanged={load} />)}
      </ul>
    </section>
  );
}

function ContractCard({ c, onChanged }: { c: BuyerContract; onChanged: () => Promise<void> }) {
  const { t } = useApp();
  const m = t.myPhones.contracts;
  const [hasRead, setHasRead] = useState(false);
  const [isCodeSent, setIsCodeSent] = useState(false);
  const [code, setCode] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function post(body: Record<string, string>): Promise<boolean> {
    setIsBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/my-contracts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: c.id, ...body }),
      });
      if (res.ok) return true;
      const key = ((await res.json().catch(() => ({}))) as { error?: string }).error ?? "";
      const errors: Record<string, string> = t.myPhones.errors;
      setError(key === "CHANGED" ? m.changed : (errors[key] ?? errors.GENERIC));
      if (key === "CHANGED") await onChanged();
    } catch {
      setError(t.myPhones.errors.GENERIC);
    } finally {
      setIsBusy(false);
    }
    return false;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!isCodeSent) {
      if (await post({ action: "send" })) setIsCodeSent(true);
      return;
    }
    if (await post({ action: "sign", textHash: c.textHash, code })) await onChanged();
  }

  return (
    <li className={`flex flex-col gap-3 p-4 sm:p-5 ${CARD}`}>
      <div>
        <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">{c.model}</h3>
        <p className="text-xs text-slate-600 dark:text-slate-400">
          № {c.number}, {c.storeName}. {c.role === "BUYER" ? m.buyer : m.guarantor}
        </p>
      </div>
      <details className="text-sm text-slate-700 dark:text-slate-300" open={!c.signedAt}>
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold">{m.text}</summary>
        <p lang="uz" tabIndex={0} className="max-h-96 overflow-y-auto whitespace-pre-wrap rounded-xl bg-slate-50 p-3 text-xs leading-5 dark:bg-slate-800/60">{c.text}</p>
      </details>
      {c.signedAt ? (
        <p className="flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 aria-hidden className="h-4 w-4" />
          {m.signed}: {new Date(c.signedAt).toLocaleString("ru-RU", { timeZone: "Asia/Tashkent" })}
        </p>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-slate-800 dark:text-slate-200">
            <input type="checkbox" required checked={hasRead} onChange={(e) => setHasRead(e.target.checked)} className="h-5 w-5 shrink-0 accent-teal-700" />
            {m.agree}
          </label>
          {isCodeSent && (
            <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200">
              {m.code}
              <input
                autoFocus required inputMode="numeric" autoComplete="one-time-code" pattern={`\\d{${CODE_LENGTH}}`} maxLength={CODE_LENGTH}
                value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                className="mt-1 block min-h-12 w-full rounded-2xl border border-slate-300 bg-white px-4 text-center font-mono text-xl tracking-[0.5em] text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </label>
          )}
          <button type="submit" disabled={isBusy} aria-busy={isBusy} className={`flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl px-4 font-semibold disabled:opacity-60 ${CTA}`}>
            {isBusy && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
            {isCodeSent ? m.sign : m.getCode}
          </button>
          {isCodeSent && (
            <button type="button" disabled={isBusy} onClick={() => void post({ action: "send" })} className="min-h-11 w-full text-sm font-semibold text-teal-700 dark:text-teal-300">
              {m.resend}
            </button>
          )}
        </form>
      )}
      {error && <p role="alert" className="text-sm font-semibold text-rose-700 dark:text-rose-300">{error}</p>}
    </li>
  );
}
