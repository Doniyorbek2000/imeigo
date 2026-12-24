"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Check,
  X,
  BadgeCheck,
  Ban,
  LogOut,
  Activity,
  Store,
  Clock,
  ShieldCheck,
  ShieldUser,
  Inbox,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { DisputesPanel } from "@/components/DisputesPanel";
import { StatusBadge } from "@/components/StatusBadge";
import { AdminLogin } from "@/components/auth/AdminLogin";
import { ADMIN_ITEM, AdminChip, AdminSection, BTN_DANGER_SOFT, BTN_PRIMARY } from "@/components/admin/AdminUi";
import { CARD } from "@/components/owner/styles";
import { ScreenGlow } from "@/components/app/ScreenGlow";
import { ShieldBadge } from "@/components/app/ShieldBadge";
import { AdminBannersPanel } from "@/components/admin/AdminBannersPanel";
import { AdminFoundPanel } from "@/components/admin/AdminFoundPanel";
import { AdminLostTicketsPanel } from "@/components/admin/AdminLostTicketsPanel";
import { AdminImeiPanel } from "@/components/admin/AdminImeiPanel";
import { AdminPaymentsPanel } from "@/components/admin/AdminPaymentsPanel";
import { AdminPromoPanel } from "@/components/admin/AdminPromoPanel";
import { AdminPromoCodes } from "@/components/admin/AdminPromoCodes";
import { AdminAppReleasePanel } from "@/components/admin/AdminAppReleasePanel";
import { AdminUsersPanel } from "@/components/admin/AdminUsersPanel";
import { unregisterPush } from "@/components/PushRegister";

interface AdminOverviewData {
  stats: {
    checksToday: number;
    flaggedDevicesPrevented: number;
    pendingCount: number;
    activePartners: number;
  };
  pendingReports: Array<{
    id: string;
    imei: string;
    brand: string | null;
    model: string | null;
    status: string;
    storeName: string | null;
    sourceType: string;
    contactInfo: string | null;
    description: string | null;
    proofUrl: string | null;
    contractNumber: string | null;
    reportedDate: string;
  }>;
  partners: Array<{
    id: string;
    storeName: string;
    city: string;
    phone: string;
    taxId: string | null;
    ownerEmail: string;
    ownerName: string;
    verified: boolean;
    recordCount: number;
  }>;
}

export default function AdminPanelPage() {
  const { t } = useApp();
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/overview");
      if (res.status === 403 || res.status === 401) {
        setForbidden(true);
        setData(null);
        return;
      }
      if (res.ok) {
        const json = (await res.json()) as AdminOverviewData;
        setForbidden(false);
        setData(json);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  /** PATCHes one item; a failure is shown instead of silently doing nothing. */
  const patchAndReload = async (id: string, url: string, body: unknown) => {
    setActionError(null);
    setBusyId(id);
    try {
      const res = await fetch(url, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        setActionError(t.partnerPage.actionFailed);
        return;
      }
      await loadOverview();
    } catch {
      setActionError(t.auth.errGeneric);
    } finally {
      setBusyId(null);
    }
  };

  const handleModerate = (id: string, action: "APPROVE" | "REJECT") =>
    patchAndReload(id, `/api/admin/reports/${id}`, { action });

  const handleTogglePartner = (id: string, verified: boolean) =>
    patchAndReload(id, `/api/admin/partners/${id}`, { verified });

  const handleLogout = async () => {
    await unregisterPush(); // needs the session, so before the sign-out request
    await fetch("/api/auth/logout", { method: "POST" });
    navigator.serviceWorker?.controller?.postMessage("CLEAR_USER_DATA"); // offline copy of /api/auth/me (public/sw.js)
    setForbidden(true);
    setData(null);
  };

  if (loading) {
    return (
      <div role="status" aria-busy="true" aria-label={t.adminPage.title} className="mx-auto max-w-7xl animate-pulse space-y-4 px-4 py-6 sm:space-y-6 sm:px-6 sm:py-8">
        <div className="h-24 rounded-[1.75rem] bg-slate-200 dark:bg-slate-800" />
        <div className="grid grid-cols-2 gap-2 sm:gap-4 md:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-24 rounded-[1.75rem] bg-slate-200 dark:bg-slate-800" />
          ))}
        </div>
        <div className="h-64 rounded-[1.75rem] bg-slate-200 dark:bg-slate-800" />
      </div>
    );
  }

  if (forbidden || !data) {
    return <AdminLogin onAuthenticated={loadOverview} />;
  }

  const a = t.adminPage;
  const pendingPartners = data.partners.filter((p) => !p.verified).length;

  return (
    <div className="relative isolate mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
      <ScreenGlow />
      {/* Teal-kit hero: gradient card, frosted icon tile, faded shield on wide screens. */}
      <header className="relative flex items-center justify-between gap-3 overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-teal-500 via-teal-700 to-teal-900 px-4 py-5 text-white shadow-[0_18px_40px_-18px_rgba(15,118,110,0.7)] sm:px-6 sm:py-6">
        <span aria-hidden className="pointer-events-none absolute -right-10 -top-16 h-48 w-48 rounded-full bg-white/10" />
        <ShieldBadge className="pointer-events-none absolute -bottom-6 right-40 hidden h-28 w-28 opacity-30 md:block" />
        <div className="relative flex min-w-0 items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-white ring-1 ring-white/25">
            <ShieldUser aria-hidden className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-lg font-extrabold leading-snug text-white sm:text-2xl">
              {t.adminPage.title}
            </h1>
            <p className="mt-0.5 text-xs text-white/80 sm:text-sm">
              {t.adminPage.subtitle}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="relative inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-white/15 px-4 text-xs font-semibold text-white ring-1 ring-white/20 transition-colors duration-150 hover:bg-white/25"
        >
          <LogOut aria-hidden className="h-4 w-4" />
          {t.partnerPage.logoutBtn}
        </button>
      </header>

      {/* Platform Stats */}
      <dl className="mt-4 grid grid-cols-2 gap-2 sm:gap-4 md:grid-cols-4">
        {[
          { label: a.statsChecksToday, value: data.stats.checksToday, Icon: Activity, icon: "bg-teal-50 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300", tone: "text-slate-900 dark:text-white" },
          { label: a.statsFlagged, value: data.stats.flaggedDevicesPrevented, Icon: ShieldCheck, icon: "bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300", tone: "text-rose-700 dark:text-rose-400" },
          { label: a.statsPending, value: data.stats.pendingCount, Icon: Clock, icon: "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300", tone: "text-amber-800 dark:text-amber-400" },
          { label: a.statsPartners, value: data.stats.activePartners, Icon: Store, icon: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300", tone: "text-teal-800 dark:text-teal-300" },
        ].map(({ label, value, Icon, icon, tone }) => (
          // dt and dd stay direct children of the row div (valid dl); flex-col-reverse shows the number first.
          <div key={label} className={`flex flex-col-reverse justify-end gap-2 p-4 ${CARD}`}>
            <dt className="flex items-center gap-2 text-xs font-semibold leading-tight text-slate-600 dark:text-slate-400">
              <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${icon}`}>
                <Icon aria-hidden className="h-4 w-4" />
              </span>
              {label}
            </dt>
            <dd className={`font-display text-3xl font-extrabold tabular-nums ${tone}`}>{value}</dd>
          </div>
        ))}
      </dl>

      {actionError && (
        <p role="alert" className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
          {actionError}
        </p>
      )}

      {/* Pending Reports Moderation Queue (kit 11 approval queue) */}
      <AdminSection
        id="pending-reports-title"
        title={t.adminPage.pendingReportsTitle}
        icon={Inbox}
        chip={<AdminChip tone={data.pendingReports.length > 0 ? "amber" : "slate"}>{data.pendingReports.length}</AdminChip>}
      >
        {data.pendingReports.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">{a.noPending}</p>
        ) : (
          <ul className="space-y-2">
            {data.pendingReports.map((rep) => (
              <li
                key={rep.id}
                className={`${ADMIN_ITEM} flex flex-col justify-between gap-3 sm:flex-row sm:items-center ${
                  busyId === rep.id ? "opacity-60" : ""
                }`}
              >
                <div className="min-w-0 space-y-1 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white">{rep.imei}</span>
                    <StatusBadge status={rep.status} />
                    <span className="text-slate-600 dark:text-slate-400">{[rep.brand, rep.model].filter(Boolean).join(" ")}</span>
                  </div>
                  <div className="wrap-break-word text-slate-700 dark:text-slate-300">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {rep.storeName ?? (rep.sourceType === "COMMUNITY" ? a.ownerReport : rep.sourceType)}
                    </span>
                    {rep.contactInfo && (
                      <>
                        {" · "}
                        <a href={`tel:${rep.contactInfo.replace(/[^\d+]/g, "")}`} className="font-mono text-teal-700 underline underline-offset-4 dark:text-teal-300">
                          {rep.contactInfo}
                        </a>
                      </>
                    )}
                    {rep.contractNumber && ` · № ${rep.contractNumber}`}
                    {rep.proofUrl && ` · ${a.proof}: ${rep.proofUrl}`}
                  </div>
                  {rep.description && <p className="text-slate-600 dark:text-slate-400">{rep.description}</p>}
                </div>

                <div className="grid shrink-0 grid-cols-2 gap-2 sm:flex sm:items-center">
                  <button
                    type="button"
                    disabled={busyId === rep.id}
                    onClick={() => void handleModerate(rep.id, "APPROVE")}
                    className={BTN_PRIMARY}
                  >
                    <Check aria-hidden className="h-3.5 w-3.5" />
                    {a.approve}
                  </button>
                  <button
                    type="button"
                    disabled={busyId === rep.id}
                    onClick={() => void handleModerate(rep.id, "REJECT")}
                    className={BTN_DANGER_SOFT}
                  >
                    <X aria-hidden className="h-3.5 w-3.5" />
                    {a.reject}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </AdminSection>

      <AdminImeiPanel />
      <AdminLostTicketsPanel />
      <AdminFoundPanel />

      <DisputesPanel onRecordChanged={() => void loadOverview()} />

      {/* Partner Stores Verification (kit 27); rows turn into cards below lg via .stack-table */}
      <AdminSection
        id="partners-title"
        title={t.adminPage.partnersTitle}
        icon={Store}
        chip={
          pendingPartners > 0 ? (
            <AdminChip tone="amber">
              <Clock aria-hidden className="h-3 w-3" />
              {a.statusPending}: {pendingPartners}
            </AdminChip>
          ) : undefined
        }
      >
        {data.partners.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">{a.noPartners}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="stack-table w-full min-w-[48rem] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600 dark:border-slate-800 dark:text-slate-400">
                  <th scope="col" className="py-2.5 pr-4 font-semibold">{a.colStore}</th>
                  <th scope="col" className="py-2.5 pr-4 font-semibold">{a.colCityContact}</th>
                  <th scope="col" className="py-2.5 pr-4 font-semibold">{a.taxIdLabel}</th>
                  <th scope="col" className="py-2.5 pr-4 font-semibold">{a.colOwner}</th>
                  <th scope="col" className="py-2.5 pr-4 text-right font-semibold">{a.colRecords}</th>
                  <th scope="col" className="py-2.5 pr-4 font-semibold">{t.partnerPage.colStatus}</th>
                  <th scope="col" className="py-2.5 text-right font-semibold">{t.partnerPage.colAction}</th>
                </tr>
              </thead>
              <tbody className="lg:divide-y lg:divide-slate-100 lg:dark:divide-slate-800">
                {data.partners.map((p) => (
                  <tr
                    key={p.id}
                    className={`align-top transition-opacity max-lg:mb-2 max-lg:rounded-2xl max-lg:bg-slate-50 max-lg:px-3 max-lg:last:mb-0 max-lg:dark:bg-slate-800 ${
                      busyId === p.id ? "opacity-60" : ""
                    }`}
                  >
                    <td data-full className="py-3 pr-4 text-sm font-semibold text-slate-900 lg:text-xs dark:text-white">{p.storeName}</td>
                    <td data-label={a.colCityContact} className="py-3 pr-4 text-slate-700 dark:text-slate-300">
                      {p.city} · {p.phone}
                    </td>
                    <td data-label={a.taxIdLabel} className="py-3 pr-4 font-mono tabular-nums text-slate-900 dark:text-slate-100">{p.taxId || "—"}</td>
                    <td data-label={a.colOwner} className="py-3 pr-4 text-slate-700 dark:text-slate-300">
                      {p.ownerName}
                      <div className="text-slate-600 dark:text-slate-400">{p.ownerEmail}</div>
                    </td>
                    <td data-label={a.colRecords} className="py-3 pr-4 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">{p.recordCount}</td>
                    <td data-label={t.partnerPage.colStatus} className="py-3 pr-4">
                      {p.verified ? (
                        <AdminChip tone="emerald">
                          <BadgeCheck aria-hidden className="h-3 w-3" /> {a.statusVerified}
                        </AdminChip>
                      ) : (
                        <AdminChip tone="amber">
                          <Clock aria-hidden className="h-3 w-3" /> {a.statusPending}
                        </AdminChip>
                      )}
                    </td>
                    <td data-full className="py-2 text-right">
                      {p.verified ? (
                        <button
                          type="button"
                          disabled={busyId === p.id}
                          onClick={() => void handleTogglePartner(p.id, false)}
                          className={`${BTN_DANGER_SOFT} max-lg:w-full`}
                        >
                          <Ban aria-hidden className="h-3.5 w-3.5" />
                          {a.revokePartner}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busyId === p.id}
                          onClick={() => void handleTogglePartner(p.id, true)}
                          className={`${BTN_PRIMARY} max-lg:w-full`}
                        >
                          <BadgeCheck aria-hidden className="h-3.5 w-3.5" />
                          {a.verifyPartner}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </AdminSection>

      <AdminPromoPanel />
      <AdminPromoCodes />
      <AdminPaymentsPanel />
      <AdminAppReleasePanel />

      <AdminUsersPanel />

      <AdminBannersPanel />
    </div>
  );
}
