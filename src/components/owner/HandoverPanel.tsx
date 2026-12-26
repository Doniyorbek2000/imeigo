"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CalendarClock, Check, CheckCircle2, ChevronRight, Handshake, History, KeyRound, LockKeyhole, MessageSquareText, Phone, Send, Smartphone, UserRound, Wallet } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { AuthError, AuthField, SubmitButton } from "@/components/auth/AuthFields";
import { BarcodeScanButton } from "@/components/BarcodeScanButton";
import type { OwnerErrorKey } from "./api";
import { CARD, CTA, TILE, TONE } from "./styles";

const EMPTY = { imei: "", phone: "", name: "" };
const MONO = "[&_input]:font-mono [&_input]:font-semibold [&_input]:tracking-[0.5px] [&_input]:tabular-nums";

interface Handover {
  id: string;
  createdAt: string;
  price: number;
  toName: string;
  toPhone: string;
}

/**
 * The seller (a store, or an owner selling their phone) registers it to the buyer: the buyer's SMS code confirms,
 * the phone lands in the buyer's account, and this screen keeps only the buyer's masked name and number.
 */
export function HandoverPanel({ onDone, isStore = false }: { onDone?: () => Promise<void>; isStore?: boolean }) {
  const { t } = useApp();
  const m = t.myPhones;
  const h = m.handover;
  // Stores also sell on installments: then the phone stays with the store, flagged by IMEI with its name and number.
  const [isInstallment, setIsInstallment] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [masked, setMasked] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<{ message: string; nonce: number } | null>(null);
  const [done, setDone] = useState<{ text: string; isNewAccount: boolean } | null>(null);
  const [price, setPrice] = useState(0);
  const [history, setHistory] = useState<Handover[] | null>(null);

  const loadHistory = useCallback(
    () =>
      fetch("/api/my-phones/handover", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { handovers?: Handover[] } | null) => setHistory(d?.handovers ?? []))
        .catch(() => setHistory([])),
    []
  );

  useEffect(() => {
    void loadHistory();
    fetch("/api/wallet", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { price?: number } | null) => setPrice(typeof d?.price === "number" ? d.price : 0))
      .catch(() => setPrice(0));
  }, [loadHistory]);

  const call = async (body: Record<string, string>) => {
    setIsBusy(true);
    try {
      const res = await fetch("/api/my-phones/handover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, ...body }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; masked?: string; toName?: string; toPhone?: string; isNewAccount?: boolean };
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

  // Any change to who or what is being registered asks for a fresh code.
  const edit = (patch: Partial<typeof EMPTY>) => {
    setForm((f) => ({ ...f, ...patch }));
    setMasked(null);
    setCode("");
    setDone(null);
  };

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const data = await call({ action: "send" });
    if (data?.masked) setMasked(data.masked);
  };

  const confirm = async (e: React.FormEvent) => {
    e.preventDefault();
    const data = await call({ action: "confirm", code });
    if (!data) return;
    // Clear the buyer's details from the screen at once: only the masked result stays.
    setForm(EMPTY);
    setMasked(null);
    setCode("");
    setDone({ text: h.done.replace("{name}", data.toName ?? "").replace("{phone}", data.toPhone ?? ""), isNewAccount: Boolean(data.isNewAccount) });
    void loadHistory();
    await onDone?.();
  };

  // Same record a store adds on /partner: charged at the store price, closed there with "paid off".
  const markInstallment = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsBusy(true);
    try {
      const res = await fetch("/api/partner/records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imei: form.imei, status: "INSTALLMENT" }),
      });
      if (res.ok) {
        setError(null);
        setForm(EMPTY);
        setDone({ text: h.installmentDone, isNewAccount: false });
        await onDone?.();
        return;
      }
      const key: OwnerErrorKey =
        res.status === 401 ? "INVALID_LOGIN" : res.status === 402 ? "INSUFFICIENT_FUNDS" : res.status === 409 ? "DUPLICATE" : "INVALID_IMEI";
      setError((prev) => ({ message: m.errors[key] ?? m.errors.GENERIC, nonce: (prev?.nonce ?? 0) + 1 }));
    } catch {
      setError((prev) => ({ message: m.errors.GENERIC, nonce: (prev?.nonce ?? 0) + 1 }));
    } finally {
      setIsBusy(false);
    }
  };

  const pickMode = (installment: boolean) => {
    setIsInstallment(installment);
    edit({});
    setError(null);
  };

  const modeBtn = (active: boolean) =>
    `inline-flex min-h-11 items-center justify-center rounded-[0.9rem] px-3 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 ${
      active
        ? "bg-white text-teal-800 shadow-sm dark:bg-slate-900 dark:text-teal-200"
        : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
    }`;

  // Cash mode walks three steps: details, the buyer's SMS code, done.
  const step = done ? 2 : masked ? 1 : 0;
  const priceChip = price > 0 && (
    <p className="inline-flex items-start gap-2 rounded-2xl bg-amber-50 px-3 py-1.5 leading-4 text-xs font-semibold text-amber-900 ring-1 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-200 dark:ring-amber-500/30">
      <Wallet aria-hidden className="mt-px h-3.5 w-3.5 shrink-0" />
      {h.priceNote.replace("{price}", price.toLocaleString("ru-RU"))}
    </p>
  );

  return (
    <section aria-labelledby="handover-title" className={`overflow-hidden ${CARD}`}>
      {/* Teal header band: what this does, in the app's hero colours. */}
      <div className="relative bg-gradient-to-br from-teal-500 via-teal-700 to-teal-900 p-4 text-white sm:p-6">
        <div aria-hidden className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-white/10" />
        <div className="relative flex items-center gap-3">
          <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25">
            <Handshake className="h-6 w-6" />
          </span>
          <h2 id="handover-title" className="min-w-0 font-display text-lg font-extrabold leading-6">
            {h.title}
          </h2>
        </div>
        <p className="relative mt-3 text-[13px] leading-5 text-teal-50/90">{isInstallment ? h.installmentText : h.text}</p>
      </div>

      <div className="space-y-4 p-4 sm:p-6">
        {isStore && (
          <div role="group" aria-labelledby="handover-status">
            <p id="handover-status" className="mb-1.5 text-xs font-semibold text-slate-900 dark:text-slate-200">
              {h.statusLabel}
            </p>
            <div className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1 dark:bg-slate-800">
              <button type="button" aria-pressed={!isInstallment} onClick={() => pickMode(false)} className={modeBtn(!isInstallment)}>
                {h.cash}
              </button>
              <button type="button" aria-pressed={isInstallment} onClick={() => pickMode(true)} className={modeBtn(isInstallment)}>
                {h.installment}
              </button>
            </div>
          </div>
        )}

        {!isInstallment && <Steps labels={h.steps} current={step} />}

        <div className="flex justify-end">
          <BarcodeScanButton onDetected={(imeis) => imeis[0] && edit({ imei: imeis[0] })} />
        </div>

        {isInstallment ? (
          <form onSubmit={markInstallment} className="space-y-3">
            <AuthField
              label={h.imeiLabel}
              icon={Smartphone}
              inputMode="numeric"
              autoComplete="off"
              required
              maxLength={19}
              value={form.imei}
              onChange={(e) => edit({ imei: e.target.value.replace(/[^\d\s-]/g, "") })}
              className={MONO}
            />
            <p className="text-sm leading-5 text-slate-600 dark:text-slate-400">{h.mdmText}</p>
            {/* The panel is a separate app under /mdm (same origin): it picks the IMEI up from sessionStorage, never from the URL. */}
            <a
              href="/api/auth/mdm-sso"
              onClick={() => sessionStorage.setItem("imego-sale-imei", form.imei.replace(/\D/g, ""))}
              className={`inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-bold transition-transform active:scale-[0.99] ${CTA}`}
            >
              <LockKeyhole aria-hidden className="h-4 w-4" />
              {h.mdmBtn}
            </a>
            <p className="border-t border-slate-100 pt-3 text-sm leading-5 text-slate-600 dark:border-slate-800 dark:text-slate-400">{h.labelOnlyText}</p>
            {priceChip}
            <SubmitButton isLoading={isBusy} label={h.installmentBtn} loadingLabel={m.loading} icon={CalendarClock} />
            <Link href="/partner" className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-teal-700 underline-offset-4 hover:underline dark:text-teal-300">
              {h.installmentList}
              <ChevronRight aria-hidden className="h-4 w-4" />
            </Link>
          </form>
        ) : (
          <form onSubmit={send} className="grid gap-4 sm:grid-cols-2">
            <AuthField
              label={h.imeiLabel}
              icon={Smartphone}
              inputMode="numeric"
              autoComplete="off"
              required
              maxLength={19}
              value={form.imei}
              onChange={(e) => edit({ imei: e.target.value.replace(/[^\d\s-]/g, "") })}
              className={`sm:col-span-2 ${MONO}`}
            />
            <AuthField
              label={h.phoneLabel}
              icon={Phone}
              type="tel"
              inputMode="tel"
              autoComplete="off"
              placeholder="+998 90 123 45 67"
              required
              maxLength={40}
              value={form.phone}
              onChange={(e) => edit({ phone: e.target.value })}
            />
            <AuthField
              label={h.nameLabel}
              icon={UserRound}
              autoComplete="off"
              required
              maxLength={80}
              value={form.name}
              onChange={(e) => edit({ name: e.target.value })}
            />
            <div className="space-y-3 sm:col-span-2">
              {priceChip}
              <button
                type="submit"
                disabled={isBusy}
                className={masked
                  ? "inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-teal-50 px-4 text-sm font-bold text-teal-900 transition-colors hover:bg-teal-100 disabled:opacity-60 dark:bg-teal-500/15 dark:text-teal-100 dark:hover:bg-teal-500/25"
                  : `inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-bold transition-transform active:scale-[0.99] disabled:opacity-60 ${CTA}`}
              >
                <Send aria-hidden className="h-4 w-4" />
                {masked ? m.resendCode : h.sendBtn}
              </button>
            </div>
          </form>
        )}

        {masked && !isInstallment && (
          <form onSubmit={confirm} className="space-y-3 rounded-[1.5rem] border border-teal-200 bg-gradient-to-br from-teal-50 to-emerald-50/60 p-4 dark:border-teal-500/30 dark:from-teal-500/10 dark:to-emerald-500/5">
            <p aria-live="polite" className="flex items-start gap-2 text-sm font-medium text-teal-950 dark:text-teal-100">
              <MessageSquareText aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-teal-600 dark:text-teal-300" />
              {h.sentTo.replace("{masked}", masked)}
            </p>
            <AuthField
              label={h.codeLabel}
              icon={KeyRound}
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              className="[&_input]:font-mono [&_input]:text-lg [&_input]:tracking-[0.3em]"
            />
            <SubmitButton isLoading={isBusy} label={h.confirmBtn} loadingLabel={m.loading} icon={Handshake} />
          </form>
        )}

        <AuthError message={error?.message ?? null} nonce={error?.nonce ?? 0} />

        {done && (
          <div role="status" className="flex items-start gap-3 rounded-[1.5rem] border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
            <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-teal-600 text-white shadow-sm">
              <CheckCircle2 className="h-5 w-5" />
            </span>
            <div className="min-w-0 space-y-1 pt-0.5">
              <p className="font-semibold">{done.text}</p>
              {done.isNewAccount && <p>{h.newAccountHint}</p>}
            </div>
          </div>
        )}

        <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
          <h3 className="flex items-center gap-2.5 text-sm font-bold text-slate-900 dark:text-white">
            <span aria-hidden className={`${TILE} h-9 w-9 rounded-xl ${TONE.blue}`}>
              <History className="h-4 w-4" />
            </span>
            {h.historyTitle}
          </h3>
          {history && history.length === 0 && <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{h.historyEmpty}</p>}
          {history && history.length > 0 && (
            <ul className="mt-3 space-y-2">
              {history.map((x) => (
                <li key={x.id} className="flex items-center gap-3 rounded-2xl bg-slate-50 px-3 py-2.5 dark:bg-slate-800/60">
                  <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-100 font-display text-sm font-extrabold text-teal-800 dark:bg-teal-500/20 dark:text-teal-200">
                    {x.toName.trim().charAt(0).toUpperCase() || "?"}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{x.toName}</span>
                    <span className="block font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400">{x.toPhone}</span>
                  </span>
                  <span className="shrink-0 text-right text-xs tabular-nums text-slate-600 dark:text-slate-400">
                    {new Date(x.createdAt).toLocaleDateString("ru-RU")}
                    {x.price > 0 && <span className="block font-semibold text-slate-800 dark:text-slate-200">{x.price.toLocaleString("ru-RU")} so'm</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

/** Three-dot progress for the cash handover: done steps get a check, the current one a ring. */
function Steps({ labels, current }: { labels: [string, string, string]; current: number }) {
  return (
    <ol className="grid grid-cols-3 gap-2">
      {labels.map((label, i) => {
        const isDone = i < current || current === labels.length - 1;
        const isCurrent = i === current && !isDone;
        return (
          <li key={label} aria-current={isCurrent ? "step" : undefined} className="flex flex-col items-center gap-1.5 text-center">
            <span className="flex w-full items-center">
              <span className={`h-0.5 flex-1 rounded-full ${i === 0 ? "opacity-0" : isDone || isCurrent ? "bg-teal-500" : "bg-slate-200 dark:bg-slate-700"}`} />
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
                  isDone
                    ? "bg-gradient-to-br from-teal-500 to-emerald-600 text-white"
                    : isCurrent
                      ? "bg-white text-teal-700 ring-2 ring-teal-500 dark:bg-slate-900 dark:text-teal-300"
                      : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                }`}
              >
                {isDone ? <Check aria-hidden className="h-4 w-4" /> : i + 1}
              </span>
              <span className={`h-0.5 flex-1 rounded-full ${i === labels.length - 1 ? "opacity-0" : i < current ? "bg-teal-500" : "bg-slate-200 dark:bg-slate-700"}`} />
            </span>
            <span className={`text-[11px] font-semibold leading-tight ${isDone || isCurrent ? "text-teal-800 dark:text-teal-200" : "text-slate-500 dark:text-slate-400"}`}>{label}</span>
          </li>
        );
      })}
    </ol>
  );
}
