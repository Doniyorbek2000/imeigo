"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CalendarClock, CheckCircle2, Handshake, KeyRound, Phone, Send, Smartphone, UserRound } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { AuthError, AuthField, SubmitButton } from "@/components/auth/AuthFields";
import { BarcodeScanButton } from "@/components/BarcodeScanButton";
import type { OwnerErrorKey } from "./api";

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
    `inline-flex min-h-11 items-center justify-center rounded-xl px-3 text-sm font-semibold transition-colors ${
      active
        ? "bg-blue-600 text-white"
        : "bg-slate-100 text-slate-900 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
    }`;

  return (
    <section aria-labelledby="handover-title" className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="handover-title" className="flex items-center gap-3 text-lg font-semibold leading-6 text-slate-900 dark:text-slate-100">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">
            <Handshake aria-hidden className="h-5 w-5" />
          </span>
          {h.title}
        </h2>
        <BarcodeScanButton onDetected={(imeis) => imeis[0] && edit({ imei: imeis[0] })} />
      </div>
      {isStore && (
        <div role="group" aria-labelledby="handover-status" className="mt-3">
          <p id="handover-status" className="mb-1.5 text-xs font-semibold text-slate-900 dark:text-slate-200">
            {h.statusLabel}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" aria-pressed={!isInstallment} onClick={() => pickMode(false)} className={modeBtn(!isInstallment)}>
              {h.cash}
            </button>
            <button type="button" aria-pressed={isInstallment} onClick={() => pickMode(true)} className={modeBtn(isInstallment)}>
              {h.installment}
            </button>
          </div>
        </div>
      )}
      <p className="mt-3 text-sm leading-5 text-slate-600 dark:text-slate-400">{isInstallment ? h.installmentText : h.text}</p>

      {isInstallment ? (
        <form onSubmit={markInstallment} className="mt-4 space-y-3">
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
          {price > 0 && <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{h.priceNote.replace("{price}", price.toLocaleString("ru-RU"))}</p>}
          <SubmitButton isLoading={isBusy} label={h.installmentBtn} loadingLabel={m.loading} icon={CalendarClock} />
          <Link href="/partner" className="inline-flex min-h-11 items-center text-sm font-semibold text-blue-700 underline-offset-4 hover:underline dark:text-blue-300">
            {h.installmentList}
          </Link>
        </form>
      ) : (
      <form onSubmit={send} className="mt-4 grid gap-4 sm:grid-cols-2">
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
          {price > 0 && <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{h.priceNote.replace("{price}", price.toLocaleString("ru-RU"))}</p>}
          <button
            type="submit"
            disabled={isBusy}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
          >
            <Send aria-hidden className="h-4 w-4" />
            {masked ? m.resendCode : h.sendBtn}
          </button>
        </div>
      </form>
      )}

      {masked && !isInstallment && (
        <form onSubmit={confirm} className="mt-4 space-y-3">
          <p aria-live="polite" className="text-sm text-slate-800 dark:text-slate-200">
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
            className="[&_input]:font-mono [&_input]:tracking-[0.3em]"
          />
          <SubmitButton isLoading={isBusy} label={h.confirmBtn} loadingLabel={m.loading} icon={Handshake} />
        </form>
      )}

      <div className="mt-3">
        <AuthError message={error?.message ?? null} nonce={error?.nonce ?? 0} />
      </div>

      {done && (
        <div role="status" className="mt-3 space-y-1 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
          <p className="flex items-center gap-2 font-semibold">
            <CheckCircle2 aria-hidden className="h-4 w-4 shrink-0" />
            {done.text}
          </p>
          {done.isNewAccount && <p>{h.newAccountHint}</p>}
        </div>
      )}

      <h3 className="mt-5 text-sm font-semibold text-slate-900 dark:text-slate-100">{h.historyTitle}</h3>
      {history && history.length === 0 && <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{h.historyEmpty}</p>}
      {history && history.length > 0 && (
        <ul className="mt-2 divide-y divide-slate-200 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
          {history.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2 text-sm">
              <span className="min-w-0 font-medium text-slate-900 dark:text-slate-100">
                {x.toName} <span className="font-mono text-slate-600 tabular-nums dark:text-slate-400">{x.toPhone}</span>
              </span>
              <span className="text-xs text-slate-600 tabular-nums dark:text-slate-400">
                {new Date(x.createdAt).toLocaleDateString("ru-RU")}
                {x.price > 0 && ` · ${x.price.toLocaleString("ru-RU")} so'm`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
