"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, MessageSquareWarning, X } from "lucide-react";
import { useApp } from "./AppProvider";
import { StatusBadge } from "./StatusBadge";
import { formatDateTime } from "@/lib/i18n";
import type { DisputeWithRecord } from "@/lib/disputes";
import { ADMIN_ITEM, AdminChip, AdminSection, BTN_DANGER_SOFT, BTN_PRIMARY } from "./admin/AdminUi";

type Props = { onRecordChanged: () => void };

/** Admin queue of buyer disputes: close it, or reject the disputed record and close it. */
export function DisputesPanel({ onRecordChanged }: Props) {
  const { t, locale } = useApp();
  const a = t.adminPage;
  const [disputes, setDisputes] = useState<DisputeWithRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const failed = (status: number) => `${t.partnerPage.actionFailed} (HTTP ${status})`;

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/disputes");
      if (!res.ok) {
        setError(failed(res.status));
        return;
      }
      setError(null);
      setDisputes(((await res.json()) as { disputes: DisputeWithRecord[] }).disputes);
    } catch {
      setError(t.auth.errGeneric);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const resolve = async (d: DisputeWithRecord, rejectRecord: boolean) => {
    if (rejectRecord && !window.confirm(a.rejectRecordConfirm.replace("{imei}", d.imei))) return;
    setBusyId(d.id);
    try {
      if (rejectRecord && d.imeiRecordId) {
        const res = await fetch(`/api/admin/reports/${d.imeiRecordId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "REJECT" }),
        });
        if (!res.ok) {
          setError(failed(res.status));
          return;
        }
        onRecordChanged();
      }
      const res = await fetch(`/api/admin/disputes/${d.id}`, { method: "PATCH" });
      if (!res.ok) {
        setError(failed(res.status));
        return;
      }
      await load();
    } catch {
      setError(t.auth.errGeneric);
    } finally {
      setBusyId(null);
    }
  };

  // Kit 28: each dispute is a card with IMEI + status chip on top, message below, a two-button action row.
  return (
    <AdminSection
      id="disputes-title"
      title={a.disputesTitle}
      icon={MessageSquareWarning}
      iconClassName="text-amber-600 dark:text-amber-400"
      chip={<AdminChip tone={disputes.length > 0 ? "rose" : "slate"}>{disputes.length}</AdminChip>}
    >
      {error && <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-400">{error}</p>}

      {disputes.length === 0 ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">{a.noDisputes}</p>
      ) : (
        <ul className="grid gap-2 lg:grid-cols-2">
          {disputes.map((d) => (
            <li key={d.id} className={`${ADMIN_ITEM} flex flex-col gap-2 ${busyId === d.id ? "opacity-60" : ""}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white">{d.imei}</p>
                  {d.storeName && <p className="text-xs text-slate-600 dark:text-slate-400">{d.storeName}</p>}
                </div>
                {d.recordStatus && <StatusBadge status={d.recordStatus} />}
              </div>
              <p className="wrap-break-word whitespace-pre-line text-xs text-slate-700 dark:text-slate-300">{d.message}</p>
              <div className="flex flex-wrap items-center justify-between gap-x-3 text-xs">
                <a href={`tel:${d.phone.replace(/[^\d+]/g, "")}`} className="inline-flex min-h-11 items-center font-mono font-semibold text-blue-700 underline decoration-blue-500/40 underline-offset-4 hover:decoration-blue-600 dark:text-blue-400">
                  {d.phone}
                </a>
                <time dateTime={d.createdAt} className="tabular-nums text-slate-600 dark:text-slate-400">
                  {formatDateTime(d.createdAt, locale)}
                </time>
              </div>
              <div className={`grid gap-2 ${d.imeiRecordId ? "grid-cols-2" : "grid-cols-1"}`}>
                <button
                  type="button"
                  disabled={busyId === d.id}
                  onClick={() => void resolve(d, false)}
                  className={BTN_PRIMARY}
                >
                  <Check aria-hidden className="h-3.5 w-3.5" />
                  {a.resolveDispute}
                </button>
                {d.imeiRecordId && (
                  <button
                    type="button"
                    disabled={busyId === d.id}
                    onClick={() => void resolve(d, true)}
                    className={BTN_DANGER_SOFT}
                  >
                    <X aria-hidden className="h-3.5 w-3.5" />
                    {a.rejectRecord}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </AdminSection>
  );
}
