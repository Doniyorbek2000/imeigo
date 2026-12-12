"use client";

import { useState } from "react";
import { CircleAlert, CircleCheck, Loader2, MessageSquareWarning } from "lucide-react";
import { useApp } from "./AppProvider";

type Props = { imei: string };

const CONTROL =
  "mt-1.5 w-full min-h-11 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-slate-900 outline-none transition " +
  "hover:border-slate-400 focus:border-blue-600 focus:ring-4 focus:ring-blue-600/15 " +
  "dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:border-blue-400";

/** Lets the phone's owner dispute a wrong record; the admin reviews it with the store. */
export function DisputeForm({ imei }: Props) {
  const { t } = useApp();
  const r = t.result;
  const [isOpen, setIsOpen] = useState(false);
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setState("sending");
    try {
      const res = await fetch("/api/disputes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imei, phone, message }),
      });
      setState(res.ok ? "sent" : "error");
    } catch {
      setState("error");
    }
  };

  if (state === "sent") {
    return (
      <p role="status" className="mt-4 flex items-start gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
        <CircleCheck aria-hidden className="mt-px h-4 w-4 shrink-0" />
        {r.disputeSent}
      </p>
    );
  }

  return (
    <div className="mt-4">
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls="dispute-form"
        onClick={() => setIsOpen((v) => !v)}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-1 text-xs font-semibold text-slate-700 underline decoration-slate-400/60 underline-offset-4 transition-colors duration-150 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
      >
        <MessageSquareWarning aria-hidden className="h-4 w-4 text-amber-600 dark:text-amber-400" />
        {r.disputeOpen}
      </button>

      {isOpen && (
        <form
          id="dispute-form"
          onSubmit={handleSubmit}
          className="mt-2 space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
              <MessageSquareWarning aria-hidden className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">{r.disputeTitle}</h3>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">{r.disputeDesc}</p>
            </div>
          </div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            {r.disputePhone}
            <input
              type="tel"
              required
              autoComplete="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              inputMode="tel"
              placeholder="+998 90 123 45 67"
              className={CONTROL}
            />
          </label>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
            {r.disputeMessage}
            <textarea
              required
              minLength={10}
              maxLength={1000}
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className={`${CONTROL} resize-y`}
            />
          </label>
          {state === "error" && (
            <p role="alert" className="flex items-start gap-2 rounded-xl bg-rose-50 p-3 text-xs font-semibold text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
              <CircleAlert aria-hidden className="mt-px h-4 w-4 shrink-0" />
              {r.disputeError}
            </p>
          )}
          <button
            type="submit"
            disabled={state === "sending"}
            aria-busy={state === "sending"}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white transition-colors duration-150 hover:bg-blue-700 disabled:cursor-wait disabled:opacity-70 sm:w-auto"
          >
            {state === "sending" && <Loader2 aria-hidden className="h-3.5 w-3.5 animate-spin" />}
            {r.disputeSubmit}
          </button>
        </form>
      )}
    </div>
  );
}
