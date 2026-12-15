"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { CheckCircle2, FileText, KeyRound, Loader2, Phone, Send, Smartphone } from "lucide-react";
import { useApp } from "../AppProvider";
import { TELEGRAM_BOT_URL } from "@/lib/app-links";
import { AppScreenHeader } from "./AppScreenHeader";

type LinkedPhone = { id: string; name: string | null; imei: string; holderName: string | null; open: boolean; pending?: boolean; status: "STOLEN" | "LOST" | null };
type Action = "STOLEN" | "LOST" | "FOUND";
type Step = "number" | "code" | "phones";

const FIELD =
  "min-h-12 w-full rounded-2xl border border-slate-200 bg-white px-4 text-base text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:border-slate-700 dark:bg-slate-950 dark:text-white";
const PRIMARY =
  "flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-blue-700 text-sm font-bold text-white transition-transform active:scale-[0.98] disabled:opacity-60";

/** Lost/stolen by SMS code: number, code, then the linked phones with status buttons. `?store=1` is the store mode. */
export function LostScreen() {
  const { t } = useApp();
  const l = t.app.lost;
  const [storeMode, setStoreMode] = useState(false);
  const [step, setStep] = useState<Step>("number");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [masked, setMasked] = useState("");
  const [phones, setPhones] = useState<LinkedPhone[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    setStoreMode(new URLSearchParams(window.location.search).get("store") === "1");
  }, []);

  const errorText = (code: string | undefined) => (code && code in l.errors ? l.errors[code as keyof typeof l.errors] : l.errors.GENERIC);

  const post = async (url: string, body: unknown) => {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) throw new Error(errorText(typeof data.error === "string" ? data.error : undefined));
    return data;
  };

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : l.errors.GENERIC);
    } finally {
      setBusy(null);
    }
  };

  const sendCode = (e: FormEvent) => {
    e.preventDefault();
    void run("send", async () => {
      const data = await post("/api/lost/send", { phone, store: storeMode });
      setMasked(String(data.masked ?? ""));
      setCode("");
      setDone(null);
      setStep("code");
    });
  };

  const verify = (e: FormEvent) => {
    e.preventDefault();
    void run("verify", async () => {
      const data = await post("/api/lost/verify", { phone, code, store: storeMode });
      setPhones((data.phones as LinkedPhone[]) ?? []);
      setStep("phones");
    });
  };

  const setStatus = (phoneId: string, action: Action) =>
    run(`${phoneId}:${action}`, async () => {
      try {
        const data = await post("/api/lost/status", { phoneId, action });
        setPhones((data.phones as LinkedPhone[]) ?? []);
        setDone(l.done[action]);
      } catch (err) {
        if (err instanceof Error && err.message === l.errors.EXPIRED) setStep("number");
        throw err;
      }
    });

  const restart = () => {
    setStep("number");
    setCode("");
    setError(null);
    setDone(null);
  };

  const statusLabel = (p: LinkedPhone) =>
    !p.open ? l.active : `${p.status === "STOLEN" ? l.stolen : l.lost}${p.pending ? ` (${l.pending})` : ""}`;

  return (
    <div className="mx-auto max-w-md space-y-4 px-4 py-4 standalone:pt-[calc(env(safe-area-inset-top)+1rem)] sm:py-8">
      <AppScreenHeader title={storeMode ? l.storeTitle : l.title} />

      <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <p className="text-sm leading-5 text-slate-600 dark:text-slate-400">{storeMode ? l.storeIntro : l.intro}</p>

        {step === "number" && (
          <form onSubmit={sendCode} className="space-y-3">
            <label htmlFor="lost-phone" className="block text-sm font-semibold text-slate-800 dark:text-slate-200">
              {l.phoneLabel}
            </label>
            <div className="relative">
              <Phone aria-hidden className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="lost-phone"
                type="tel"
                inputMode="tel"
                autoComplete={storeMode ? "off" : "tel"}
                required
                maxLength={20}
                placeholder="+998 90 123 45 67"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className={`${FIELD} pl-10`}
              />
            </div>
            <button type="submit" disabled={busy !== null} className={PRIMARY}>
              {busy === "send" ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <Send aria-hidden className="h-4 w-4" />}
              {l.sendBtn}
            </button>
          </form>
        )}

        {step === "code" && (
          <form onSubmit={verify} className="space-y-3">
            <p role="status" className="rounded-2xl bg-blue-50 px-4 py-3 text-sm text-blue-900 dark:bg-blue-500/15 dark:text-blue-100">
              {l.codeSent.replace("{masked}", masked)}
            </p>
            <label htmlFor="lost-code" className="block text-sm font-semibold text-slate-800 dark:text-slate-200">
              {l.codeLabel}
            </label>
            <input
              id="lost-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              maxLength={4}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              className={`${FIELD} text-center font-mono text-2xl tracking-[0.5em]`}
            />
            <button type="submit" disabled={busy !== null || code.length !== 4} className={PRIMARY}>
              {busy === "verify" ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <KeyRound aria-hidden className="h-4 w-4" />}
              {l.verifyBtn}
            </button>
            <button type="button" onClick={restart} className="min-h-11 w-full text-sm font-semibold text-blue-700 dark:text-blue-300">
              {l.otherNumber}
            </button>
          </form>
        )}

        {step === "phones" && (
          <div className="space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">{l.pickTitle}</h2>
            {done && (
              <p role="status" className="flex items-start gap-2 rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-100">
                <CheckCircle2 aria-hidden className="mt-0.5 h-4 w-4 shrink-0" /> {done}
              </p>
            )}
            <ul className="space-y-3">
              {phones.map((p) => (
                <li key={p.id} className="rounded-2xl bg-slate-50 p-3 dark:bg-slate-800">
                  <div className="flex items-start gap-3">
                    <Smartphone aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-blue-700 dark:text-blue-300" />
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-slate-900 dark:text-white">{p.name ?? "—"}</p>
                      <p className="font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400">{p.imei}</p>
                      {p.holderName && <p className="text-xs text-slate-600 dark:text-slate-400">{l.holder.replace("{name}", p.holderName)}</p>}
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-bold ${p.open ? "bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200" : "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200"}`}
                    >
                      {statusLabel(p)}
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    {(["STOLEN", "LOST"] as const).map((a) => (
                      <button
                        key={a}
                        type="button"
                        disabled={busy !== null || (p.open && p.status === a)}
                        onClick={() => void setStatus(p.id, a)}
                        className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-rose-600 text-sm font-bold text-white active:scale-[0.98] disabled:opacity-50"
                      >
                        {busy === `${p.id}:${a}` && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
                        {a === "STOLEN" ? l.markStolen : l.markLost}
                      </button>
                    ))}
                    {p.open && (
                      <button
                        type="button"
                        disabled={busy !== null}
                        onClick={() => void setStatus(p.id, "FOUND")}
                        className="col-span-2 flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-sm font-bold text-white active:scale-[0.98] disabled:opacity-50"
                      >
                        {busy === `${p.id}:FOUND` && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
                        {l.markFound}
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            <button type="button" onClick={restart} className="min-h-11 w-full text-sm font-semibold text-blue-700 dark:text-blue-300">
              {l.otherNumber}
            </button>
          </div>
        )}

        {error && (
          <p role="alert" className="text-sm font-semibold text-rose-700 dark:text-rose-300">
            {error}
          </p>
        )}
      </section>

      {!storeMode && (
        <section className="space-y-3 rounded-3xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">{l.noNumberTitle}</h2>
          <p className="text-sm leading-5 text-slate-600 dark:text-slate-400">{l.noNumberText}</p>
          <div className="grid grid-cols-2 gap-2">
            <a
              href={TELEGRAM_BOT_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-slate-100 text-sm font-bold text-slate-900 active:scale-[0.98] dark:bg-slate-800 dark:text-white"
            >
              <Send aria-hidden className="h-4 w-4" /> {l.writeAdmin}
            </a>
            <Link
              href="/report"
              className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-slate-100 text-sm font-bold text-slate-900 active:scale-[0.98] dark:bg-slate-800 dark:text-white"
            >
              <FileText aria-hidden className="h-4 w-4" /> {l.writeReport}
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}
