"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  LogOut,
  CheckCircle2,
  Clock,
  Plus,
  Layers,
  Eye,
  BadgeCheck,
  Trash2,
  Hash,
  FileText,
  Loader2,
  AlertTriangle,
  Smartphone,
  Store,
  LockKeyhole,
  ArrowRight,
  Wallet,
  ScanBarcode,
  ShieldAlert,
  ChevronRight,
  ListChecks,
} from "lucide-react";
import Link from "next/link";
import { useApp } from "@/components/AppProvider";
import { PartnerAlerts } from "@/components/PartnerAlerts";
import { PartnerAuth } from "@/components/auth/PartnerAuth";
import { AuthField } from "@/components/auth/AuthFields";
import { StatusBadge } from "@/components/StatusBadge";
import { BarcodeScanButton } from "@/components/BarcodeScanButton";
import { HandoverPanel } from "@/components/owner/HandoverPanel";
import { CARD as SURFACE, CTA, TILE, TONE } from "@/components/owner/styles";
import { ScreenGlow } from "@/components/app/ScreenGlow";
import { ShieldBadge } from "@/components/app/ShieldBadge";
import { validateImeiLuhn } from "@/lib/luhn";
import type { SeedImeiStatus } from "@/lib/seed-data";
import type { StoreAlert } from "@/lib/partner-alerts";
import { unregisterPush } from "@/components/PushRegister";

interface PartnerStoreInfo {
  id: string;
  storeName: string;
  city: string;
  phone: string;
  address: string | null;
  verified: boolean;
}

interface PartnerRecord {
  id: string;
  imei: string;
  imei2?: string | null;
  serialNumber?: string | null;
  brand: string | null;
  model: string | null;
  status: SeedImeiStatus;
  moderationStatus: string;
  contractNumber: string | null;
  description: string | null;
  reportedDate: string;
  paidOffAt: string | null;
  checkCount: number;
}

type Notice = { tone: "ok" | "error"; text: string };

// CLEAN from a store = "Sotdim" (a sale record: buyers see who sold it). MDM locks come from the MDM panel itself.
const ADDABLE_STATUSES: SeedImeiStatus[] = ["INSTALLMENT", "CLEAN", "STOLEN"];

const CONTROL =
  "w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition " +
  "hover:border-slate-300 focus:border-teal-500 focus:ring-4 focus:ring-teal-500/15 dark:border-slate-700 dark:bg-slate-950 " +
  "dark:text-white dark:hover:border-slate-600 dark:focus:border-teal-400";

// Teal-kit surface (same as the profile and my-phones cards) with room inside.
const CARD = `${SURFACE} p-4 sm:p-6`;
const ICON_TILE = `${TILE} h-10 w-10`;
const SECTION_TITLE = "flex items-center gap-3 font-display text-base font-extrabold text-slate-900 dark:text-white";

export default function PartnerDashboardPage() {
  const { t } = useApp();
  const p = t.partnerPage;
  const [loading, setLoading] = useState(true);
  const [store, setStore] = useState<PartnerStoreInfo | null>(null);
  const [records, setRecords] = useState<PartnerRecord[]>([]);
  const [totalChecks, setTotalChecks] = useState(0);
  const [alerts, setAlerts] = useState<StoreAlert[]>([]);
  const [telegram, setTelegram] = useState({ linked: false, available: false });

  // Add IMEI state
  const [singleImei, setSingleImei] = useState("");
  const [singleImei2, setSingleImei2] = useState("");
  const [singleSerial, setSingleSerial] = useState("");
  const [singleStatus, setSingleStatus] = useState<SeedImeiStatus>("INSTALLMENT");
  const [singleContract, setSingleContract] = useState("");
  const [singleDesc, setSingleDesc] = useState("");
  const [bulkText, setBulkText] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [savingForm, setSavingForm] = useState<"single" | "bulk" | null>(null);
  const [busyRecordId, setBusyRecordId] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    try {
      const res = await fetch("/api/partner/records");
      if (!res.ok) {
        setStore(null);
        setRecords([]);
        return;
      }
      const data = await res.json();
      setStore(data.store);
      setRecords(data.records || []);
      setTotalChecks(data.totalChecks || 0);
      setAlerts(data.alerts || []);
      setTelegram({ linked: Boolean(data.telegramLinked), available: Boolean(data.telegramAvailable) });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const [walletBalance, setWalletBalance] = useState<number | null>(null);
  useEffect(() => {
    if (!store) return;
    fetch("/api/wallet", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { balance?: number } | null) => setWalletBalance(typeof d?.balance === "number" ? d.balance : null))
      .catch(() => setWalletBalance(null));
  }, [store, records.length]);

  const postRecords = async (body: unknown) => {
    const res = await fetch("/api/partner/records", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return { res, data: await res.json().catch(() => ({})) };
  };

  const handleLogout = async () => {
    await unregisterPush(); // needs the session, so before the sign-out request
    await fetch("/api/auth/logout", { method: "POST" });
    navigator.serviceWorker?.controller?.postMessage("CLEAR_USER_DATA"); // offline copy of /api/auth/me (public/sw.js)
    setStore(null);
    setRecords([]);
  };

  const handleAddSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    const check = validateImeiLuhn(singleImei);
    if (!check.isValid) {
      setNotice({ tone: "error", text: t.hero.luhnInvalid });
      return;
    }
    setSavingForm("single");
    try {
      const { res, data } = await postRecords({
        imei: check.normalized,
        imei2: singleImei2,
        serialNumber: singleSerial,
        status: singleStatus,
        contractNumber: singleContract,
        description: singleDesc,
      });
      if (!res.ok) {
        setNotice({ tone: "error", text: data.error === "INSUFFICIENT_FUNDS" ? p.insufficientFunds : data.error === "DUPLICATE" ? p.duplicateRecord : data.error || p.actionFailed });
        return;
      }
      setSingleImei("");
      setSingleImei2("");
      setSingleSerial("");
      setSingleContract("");
      setSingleDesc("");
      setNotice({ tone: "ok", text: data.autoApproved ? p.addedActive : p.addedPending });
      await loadDashboard();
    } catch {
      setNotice({ tone: "error", text: t.auth.errGeneric });
    } finally {
      setSavingForm(null);
    }
  };

  const handleAddBulk = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    const lines = bulkText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    // "IMEI, [IMEI2], contract, notes": the 2nd field counts as IMEI2 only when it is a valid IMEI.
    const entries = lines.map((line) => {
      const parts = line.split(",").map((part) => part.trim());
      const hasImei2 = validateImeiLuhn(parts[1] || "").isValid;
      const rest = hasImei2 ? parts.slice(2) : parts.slice(1);
      return {
        imei: parts[0] || "",
        imei2: hasImei2 ? parts[1] : "",
        contractNumber: rest[0] || "",
        description: rest.slice(1).join(", "),
      };
    });

    setSavingForm("bulk");
    try {
      const { res, data } = await postRecords({ status: "INSTALLMENT", entries });
      if (!res.ok) {
        setNotice({ tone: "error", text: data.error === "INSUFFICIENT_FUNDS" ? p.insufficientFunds : data.error === "DUPLICATE" ? p.duplicateRecord : data.error || p.actionFailed });
        return;
      }
      setBulkText("");
      setNotice({
        tone: data.errorCount > 0 ? "error" : "ok",
        text: `${p.bulkResult
          .replace("{created}", String(data.createdCount ?? 0))
          .replace("{errors}", String(data.errorCount ?? 0))}${
          (data.errors ?? []).some((er: { error?: string }) => er.error === "INSUFFICIENT_FUNDS") ? ` ${p.insufficientFunds}` : ""
        }${(data.errors ?? []).some((er: { error?: string }) => er.error === "DUPLICATE") ? ` ${p.duplicateRecord}` : ""}`,
      });
      await loadDashboard();
    } catch {
      setNotice({ tone: "error", text: t.auth.errGeneric });
    } finally {
      setSavingForm(null);
    }
  };

  /** Runs a row action; a failure is shown instead of silently doing nothing. */
  const runRecordAction = async (id: string, request: () => Promise<Response>) => {
    setBusyRecordId(id);
    try {
      const res = await request();
      if (!res.ok) {
        setNotice({ tone: "error", text: p.actionFailed });
        return;
      }
      await loadDashboard();
    } catch {
      setNotice({ tone: "error", text: t.auth.errGeneric });
    } finally {
      setBusyRecordId(null);
    }
  };

  const handleMarkPaidOff = (id: string) =>
    runRecordAction(id, () => fetch(`/api/partner/records/${id}/payoff`, { method: "PATCH" }));

  const handleDelete = (id: string) => {
    if (!window.confirm(p.deleteConfirm)) return;
    void runRecordAction(id, () => fetch(`/api/partner/records/${id}`, { method: "DELETE" }));
  };

  if (loading) {
    return (
      <div role="status" aria-busy="true" aria-label={p.title} className="mx-auto max-w-7xl animate-pulse space-y-4 px-4 py-8 standalone:py-4 sm:space-y-6 sm:px-6">
        <div className="h-28 rounded-[1.75rem] bg-slate-200 dark:bg-slate-800" />
        <div className="grid grid-cols-2 gap-2 sm:gap-4 md:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-24 rounded-[1.5rem] bg-slate-200 dark:bg-slate-800" />
          ))}
        </div>
        <div className="h-64 rounded-[1.75rem] bg-slate-200 dark:bg-slate-800" />
      </div>
    );
  }

  if (!store) {
    return <PartnerAuth onAuthenticated={loadDashboard} />;
  }

  const activeCount = records.filter((r) => r.status === "INSTALLMENT").length;
  const paidOffCount = records.filter((r) => r.status === "PAID_OFF").length;
  const stats = [
    { label: p.statsTotal, value: records.length, tone: "bg-teal-100 text-teal-700 dark:bg-teal-500/20 dark:text-teal-300", icon: Smartphone },
    { label: p.statsActive, value: activeCount, tone: "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300", icon: Clock },
    { label: p.statsPaidOff, value: paidOffCount, tone: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300", icon: CheckCircle2 },
    { label: p.statsChecks, value: totalChecks, tone: "bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300", icon: Eye },
  ];
  const StoreStateIcon = store.verified ? BadgeCheck : Clock;

  return (
    <div className="relative isolate mx-auto max-w-7xl px-4 py-8 standalone:pt-[calc(env(safe-area-inset-top)+1rem)] standalone:pb-6 sm:px-6">
      <ScreenGlow />
      {/* Retailer header: the app's teal hero band, with the store's name and state. */}
      <header className="relative flex flex-wrap items-center justify-between gap-3 overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-teal-500 via-teal-700 to-teal-900 px-4 py-5 text-white shadow-[0_18px_40px_-18px_rgba(15,118,110,0.7)] sm:px-6 sm:py-6">
        <div aria-hidden className="pointer-events-none absolute -right-12 -top-16 h-48 w-48 rounded-full bg-white/10" />
        <ShieldBadge className="pointer-events-none absolute -bottom-6 right-40 hidden h-28 w-28 opacity-30 md:block" />
        <div className="relative flex min-w-0 items-center gap-3">
          <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-white ring-1 ring-white/25">
            <Store className="h-6 w-6" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="truncate font-display text-lg font-extrabold sm:text-2xl">{store.storeName}</h1>
              <StoreStateIcon
                aria-hidden
                className={`h-4 w-4 shrink-0 sm:h-5 sm:w-5 ${store.verified ? "text-emerald-300" : "text-amber-300"}`}
              />
            </div>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-teal-50/90">
              <span className={`rounded-full px-2 py-0.5 font-semibold ring-1 ${store.verified ? "bg-emerald-400/20 text-emerald-100 ring-emerald-300/40" : "bg-amber-400/20 text-amber-100 ring-amber-300/40"}`}>
                {store.verified ? p.verifiedBadge : p.pendingBadge}
              </span>
              {[store.city, store.phone, store.address].filter(Boolean).join(" · ")}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="relative inline-flex min-h-11 items-center gap-1.5 rounded-full bg-white/15 px-4 text-xs font-semibold text-white ring-1 ring-white/25 transition-colors hover:bg-white/25 focus-visible:outline-white"
        >
          <LogOut aria-hidden className="h-4 w-4" />
          {p.logoutBtn}
        </button>
      </header>

      {/* KPI tiles */}
      <dl className="mt-4 grid grid-cols-2 gap-2 sm:mt-6 sm:gap-4 md:grid-cols-4">
        {stats.map(({ label, value, tone, icon: Icon }) => (
          <div key={label} className={`flex items-center gap-3 p-3 sm:p-4 ${SURFACE}`}>
            <span aria-hidden className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full sm:h-11 sm:w-11 ${tone}`}>
              <Icon className="h-5 w-5" />
            </span>
            <div className="flex min-w-0 flex-col-reverse">
              <dt className="text-xs leading-tight text-slate-600 dark:text-slate-400">{label}</dt>
              <dd className="font-display text-xl font-extrabold leading-tight tabular-nums text-slate-900 sm:text-2xl dark:text-white">{value}</dd>
            </div>
          </div>
        ))}
      </dl>

      {/* One store account: installment sales (NasiyaGuard MDM, a separate app under /mdm) open from here without a second login. */}
      <section
        aria-labelledby="mdm-card-title"
        className={`mt-4 flex flex-col gap-3 p-4 sm:mt-6 sm:flex-row sm:items-center sm:justify-between sm:p-5 ${SURFACE}`}
      >
        <div className="flex items-start gap-3">
          <span aria-hidden className={`${TILE} ${TONE.indigo}`}>
            <LockKeyhole className="h-5 w-5" />
          </span>
          <div>
            <h2 id="mdm-card-title" className="font-display text-base font-extrabold text-slate-900 dark:text-white">{p.mdmCardTitle}</h2>
            <p className="mt-0.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{p.mdmCardText}</p>
          </div>
        </div>
        <a
          href="/api/auth/mdm-sso"
          className={`inline-flex min-h-12 shrink-0 items-center justify-center gap-1.5 rounded-2xl px-5 text-sm font-bold transition-transform active:scale-[0.98] ${CTA}`}
        >
          {p.mdmCardBtn}
          <ArrowRight aria-hidden className="h-4 w-4" />
        </a>
      </section>

      <section
        aria-labelledby="stock-card-title"
        className={`mt-4 flex flex-col gap-3 p-4 sm:mt-6 sm:flex-row sm:items-center sm:justify-between sm:p-5 ${SURFACE}`}
      >
        <div className="flex items-start gap-3">
          <span aria-hidden className={`${TILE} ${TONE.indigo}`}>
            <ScanBarcode className="h-5 w-5" />
          </span>
          <div>
            <h2 id="stock-card-title" className="font-display text-base font-extrabold text-slate-900 dark:text-white">{p.stockCardTitle}</h2>
            <p className="mt-0.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{p.stockCardText}</p>
          </div>
        </div>
        <a
          href="/api/auth/mdm-sso?to=shop"
          className={`inline-flex min-h-12 shrink-0 items-center justify-center gap-1.5 rounded-2xl px-5 text-sm font-bold transition-transform active:scale-[0.98] ${CTA}`}
        >
          {p.stockCardBtn}
          <ArrowRight aria-hidden className="h-4 w-4" />
        </a>
      </section>

      {/* Used phones the store bought from people: owned and passed on with the same transfer flow as owners (/my-phones). */}
      <section
        aria-labelledby="bought-card-title"
        className={`mt-4 flex flex-col gap-3 p-4 sm:mt-6 sm:flex-row sm:items-center sm:justify-between sm:p-5 ${SURFACE}`}
      >
        <div className="flex items-start gap-3">
          <span aria-hidden className={`${TILE} ${TONE.blue}`}>
            <Smartphone className="h-5 w-5" />
          </span>
          <div>
            <h2 id="bought-card-title" className="font-display text-base font-extrabold text-slate-900 dark:text-white">{t.myPhones.transfer.storeLink}</h2>
            <p className="mt-0.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{t.myPhones.transfer.storeLinkText}</p>
          </div>
        </div>
        <Link
          href="/my-phones"
          className="inline-flex min-h-12 shrink-0 items-center justify-center gap-1.5 rounded-2xl bg-teal-50 px-5 text-sm font-bold text-teal-900 transition-colors hover:bg-teal-100 dark:bg-teal-500/15 dark:text-teal-100 dark:hover:bg-teal-500/25"
        >
          {t.myPhones.transfer.storeLink}
          <ArrowRight aria-hidden className="h-4 w-4" />
        </Link>
      </section>

      <div className="mt-4 sm:mt-6">
        <HandoverPanel isStore onDone={loadDashboard} />
      </div>

      <div className="mt-4 grid gap-2 sm:mt-6 sm:grid-cols-2 sm:gap-4">
        {[
          {
            href: "/wallet",
            icon: Wallet,
            tone: TONE.amber,
            title: p.walletCardTitle.replace("{balance}", walletBalance === null ? "…" : walletBalance.toLocaleString("ru-RU")),
            text: p.walletCardText,
            show: true,
          },
          { href: "/lost?store=1", icon: ShieldAlert, tone: TONE.rose, title: p.lostCardTitle, text: p.lostCardText, show: store.verified },
        ]
          .filter((c) => c.show)
          .map(({ href, icon: Icon, tone, title, text }) => (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-3 p-4 transition-colors hover:bg-teal-50/60 sm:p-5 dark:hover:bg-teal-500/10 ${SURFACE} ${href === "/wallet" ? "native-ios:hidden" : ""}`}
            >
              <span aria-hidden className={`${TILE} ${tone}`}>
                <Icon className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-display text-base font-extrabold tabular-nums text-slate-900 dark:text-white">{title}</span>
                <span className="mt-0.5 block text-sm leading-relaxed text-slate-600 dark:text-slate-400">{text}</span>
              </span>
              <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-50 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300">
                <ChevronRight className="h-4 w-4" />
              </span>
            </Link>
          ))}
      </div>

      {notice && (
        <div
          role={notice.tone === "error" ? "alert" : "status"}
          className={`mt-4 flex animate-fade-in items-start gap-2 rounded-2xl border px-4 py-3 text-sm font-semibold ${
            notice.tone === "error"
              ? "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
              : "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
          }`}
        >
          {notice.tone === "error" ? (
            <AlertTriangle aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <CheckCircle2 aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          {notice.text}
        </div>
      )}

      {/* Add Single & Bulk Forms */}
      <div className="mt-4 grid gap-4 sm:mt-6 sm:gap-6 lg:grid-cols-2">
        <form onSubmit={handleAddSingle} aria-labelledby="add-single-title" className={CARD}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="add-single-title" className={SECTION_TITLE}>
              <span aria-hidden className={`${ICON_TILE} ${TONE.teal}`}>
                <Plus className="h-5 w-5" />
              </span>
              {p.addSingleTitle}
            </h2>
            <BarcodeScanButton
              onDetected={(imeis) => {
                if (imeis[0]) setSingleImei(imeis[0]);
                if (imeis[1]) setSingleImei2(imeis[1]);
              }}
            />
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <AuthField
              label={p.imeiLabel}
              icon={Smartphone}
              required
              inputMode="numeric"
              autoComplete="off"
              maxLength={15}
              value={singleImei}
              onChange={(e) => setSingleImei(e.target.value.replace(/\D/g, ""))}
              placeholder={p.imeiPlaceholder}
              className="sm:col-span-2 [&_input]:font-mono [&_input]:tracking-wider"
            />
            <AuthField
              label={p.imei2Placeholder}
              inputMode="numeric"
              autoComplete="off"
              maxLength={15}
              value={singleImei2}
              onChange={(e) => setSingleImei2(e.target.value.replace(/\D/g, ""))}
              className="[&_input]:font-mono"
            />
            <AuthField
              label={p.serialPlaceholder}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              maxLength={20}
              value={singleSerial}
              onChange={(e) => setSingleSerial(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
              className="[&_input]:font-mono"
            />
            <div>
              <label htmlFor="single-status" className="mb-1.5 block text-xs font-semibold text-slate-900 dark:text-slate-200">
                {p.statusLabel}
              </label>
              <select
                id="single-status"
                value={singleStatus}
                onChange={(e) => setSingleStatus(e.target.value as SeedImeiStatus)}
                className={CONTROL}
              >
                {ADDABLE_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s === "CLEAN" ? p.statusSold : t.statusLabels[s]}
                  </option>
                ))}
              </select>
            </div>
            <AuthField
              label={p.contractLabel}
              icon={Hash}
              autoComplete="off"
              value={singleContract}
              onChange={(e) => setSingleContract(e.target.value)}
            />
            <AuthField
              label={p.noteLabel}
              icon={FileText}
              autoComplete="off"
              value={singleDesc}
              onChange={(e) => setSingleDesc(e.target.value)}
              placeholder={p.notePlaceholder}
              className="sm:col-span-2"
            />
          </div>
          <button
            type="submit"
            disabled={savingForm === "single"}
            aria-busy={savingForm === "single"}
            className={`mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl px-6 text-sm font-bold transition duration-150 active:scale-[0.99] disabled:cursor-wait disabled:opacity-80 ${CTA}`}
          >
            {savingForm === "single" ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <Plus aria-hidden className="h-4 w-4" />}
            {p.addBtn}
          </button>
        </form>

        <form onSubmit={handleAddBulk} aria-labelledby="add-bulk-title" className={`flex flex-col ${CARD}`}>
          <h2 id="add-bulk-title" className={SECTION_TITLE}>
            <span aria-hidden className={`${ICON_TILE} ${TONE.blue}`}>
              <Layers className="h-5 w-5" />
            </span>
            {p.bulkTitle}
          </h2>
          <p id="bulk-hint" className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            {p.bulkHint}
          </p>
          <textarea
            rows={7}
            required
            aria-labelledby="add-bulk-title"
            aria-describedby="bulk-hint"
            spellCheck={false}
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
            placeholder={"358912440192831, NS-101, 12 oy nasiya\n352678901122334, 352678901122342, NS-102, 6 oy"}
            className={`mt-4 flex-1 resize-y font-mono text-xs leading-relaxed placeholder:text-slate-500 ${CONTROL}`}
          />
          {/* Secondary action: outlined surface with a blue glyph, like the kit's "Xavfsizlik tekshiruvi" tile. */}
          <button
            type="submit"
            disabled={savingForm === "bulk"}
            aria-busy={savingForm === "bulk"}
            className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-teal-50 px-6 text-sm font-bold text-teal-900 transition duration-150 hover:bg-teal-100 active:scale-[0.99] disabled:cursor-wait disabled:opacity-80 dark:bg-teal-500/15 dark:text-teal-100 dark:hover:bg-teal-500/25"
          >
            {savingForm === "bulk" ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <Layers aria-hidden className="h-4 w-4" />}
            {p.bulkBtn}
          </button>
        </form>
      </div>

      <PartnerAlerts alerts={alerts} telegramLinked={telegram.linked} telegramAvailable={telegram.available} />

      {/* Store Records Table */}
      {/* Records list (kit "So'nggi savdolar" card): title row, hairline-divided rows, status pill. */}
      <section aria-labelledby="records-title" className={`mt-4 sm:mt-6 ${CARD}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="records-title" className={SECTION_TITLE}>
            <span aria-hidden className={`${ICON_TILE} ${TONE.amber}`}>
              <ListChecks className="h-5 w-5" />
            </span>
            {p.recordsTitle}
          </h2>
          {records.length > 0 && (
            <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-bold tabular-nums text-teal-800 dark:bg-teal-500/15 dark:text-teal-200">
              {p.statsTotal}: {records.length}
            </span>
          )}
        </div>
        {records.length === 0 ? (
          <div className="mt-4 flex flex-col items-center gap-3 rounded-[1.5rem] bg-gradient-to-br from-teal-50 to-emerald-50/60 px-6 py-10 text-center dark:from-teal-500/10 dark:to-emerald-500/5">
            <ShieldBadge className="h-20 w-20 drop-shadow-[0_8px_14px_rgba(15,118,110,0.35)]" />
            <p className="max-w-sm text-sm text-slate-600 dark:text-slate-400">{p.recordsEmpty}</p>
          </div>
        ) : (
          <div className="mt-2 overflow-x-auto">
            <table className="stack-table w-full min-w-[40rem] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600 dark:border-slate-800 dark:text-slate-400">
                  <th scope="col" className="py-3 pr-4 font-semibold">IMEI</th>
                  <th scope="col" className="py-3 pr-4 font-semibold">{p.colModel}</th>
                  <th scope="col" className="py-3 pr-4 font-semibold">{p.colContract}</th>
                  <th scope="col" className="py-3 pr-4 font-semibold">{p.colStatus}</th>
                  <th scope="col" className="py-3 pr-4 text-right font-semibold">{p.colChecks}</th>
                  <th scope="col" className="py-3 text-right font-semibold">{p.colAction}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {records.map((rec) => {
                  const isBusy = busyRecordId === rec.id;
                  return (
                    <tr key={rec.id} className={`align-middle transition-opacity ${isBusy ? "opacity-60" : ""}`}>
                      <td data-full className="py-3.5 pr-4 font-mono text-[13px] font-semibold tabular-nums text-slate-900 dark:text-white">
                        {rec.imei}
                        {rec.imei2 && <div className="font-medium text-slate-600 dark:text-slate-400">{rec.imei2}</div>}
                        {rec.serialNumber && (
                          <div className="font-medium text-slate-600 dark:text-slate-400">S/N {rec.serialNumber}</div>
                        )}
                      </td>
                      <td data-label={p.colModel} className="py-3.5 pr-4 text-sm font-semibold text-slate-900 dark:text-white">
                        {[rec.brand, rec.model].filter(Boolean).join(" ") || "—"}
                      </td>
                      <td data-label={p.colContract} className="py-3.5 pr-4 font-mono text-[13px] text-slate-600 dark:text-slate-400">{rec.contractNumber || "—"}</td>
                      <td data-label={p.colStatus} className="py-3.5 pr-4">
                        <StatusBadge status={rec.status} label={rec.status === "CLEAN" ? p.statusSold : undefined} />
                      </td>
                      <td data-label={p.colChecks} className="py-3.5 pr-4 text-right font-mono text-[13px] font-semibold tabular-nums text-slate-900 dark:text-white">{rec.checkCount}</td>
                      <td data-full className="py-2.5 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {rec.status === "INSTALLMENT" ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleMarkPaidOff(rec.id)}
                              className={`inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-2xl px-4 text-xs font-bold transition-transform duration-150 active:scale-[0.98] disabled:cursor-wait ${CTA}`}
                            >
                              <CheckCircle2 aria-hidden className="h-4 w-4" />
                              {p.markPaidOff}
                            </button>
                          ) : rec.status === "PAID_OFF" ? (
                            <span className="inline-flex items-center gap-1 whitespace-nowrap font-semibold text-emerald-700 dark:text-emerald-400">
                              <CheckCircle2 aria-hidden className="h-4 w-4" />
                              {p.paidOffLabel}
                            </span>
                          ) : null}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDelete(rec.id)}
                            aria-label={`${p.deleteRecord} ${rec.imei}`}
                            title={p.deleteRecord}
                            className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-500 transition-colors duration-150 dark:bg-slate-800 hover:bg-rose-50 hover:text-rose-600 disabled:cursor-wait dark:text-slate-400 dark:hover:bg-rose-500/10 dark:hover:text-rose-400"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
