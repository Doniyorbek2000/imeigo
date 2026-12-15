"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, HandHeart } from "lucide-react";
import type { FoundReportView } from "@/lib/found";
import { ADMIN_ITEM, AdminChip, AdminSection, BTN_PRIMARY } from "./AdminUi";

const tel = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;

/** Open "I found a phone" messages: finder and (if matched) owner contacts, so the admin can connect them. */
export function AdminFoundPanel() {
  const [reports, setReports] = useState<FoundReportView[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/found", { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      setReports(((await res.json()) as { reports: FoundReportView[] }).reports);
    } catch {
      setError("Topilgan telefon xabarlarini yuklab bo'lmadi.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const close = async (id: string) => {
    setBusyId(id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/found/${id}`, { method: "PATCH" });
      if (!res.ok) throw new Error(String(res.status));
      await load();
    } catch {
      setError("Yopib bo'lmadi. Qayta urinib ko'ring.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AdminSection
      id="admin-found-title"
      title="Topilgan telefonlar"
      icon={HandHeart}
      iconClassName="text-violet-600 dark:text-violet-400"
      chip={reports ? <AdminChip tone={reports.length > 0 ? "amber" : "slate"}>{reports.length}</AdminChip> : undefined}
    >
      {error && (
        <p role="alert" className="text-sm font-semibold text-rose-700 dark:text-rose-300">
          {error}
        </p>
      )}
      {reports?.length === 0 && <p className="text-sm text-slate-500 dark:text-slate-400">Ochiq xabar yo'q.</p>}
      {reports && reports.length > 0 && (
        <ul className="space-y-2">
          {reports.map((r) => (
            <li key={r.id} className={`${ADMIN_ITEM} flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between ${busyId === r.id ? "opacity-60" : ""}`}>
              <div className="min-w-0 space-y-1 text-xs text-slate-700 dark:text-slate-300">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white">{r.imei}</span>
                  {r.recordStatus ? (
                    <AdminChip tone="rose">{[r.brand, r.model].filter(Boolean).join(" ") || "Yo'qolgan deb belgilangan"}</AdminChip>
                  ) : (
                    <AdminChip tone="slate">Bazada yo'qolgan emas</AdminChip>
                  )}
                </div>
                <p>
                  <span className="font-semibold text-slate-900 dark:text-white">Topgan:</span> {r.finderName}
                  {r.finderPhone && (
                    <>
                      {" · "}
                      <a href={tel(r.finderPhone)} className="font-mono text-blue-700 underline-offset-4 hover:underline dark:text-blue-300">
                        {r.finderPhone}
                      </a>
                    </>
                  )}
                </p>
                {(r.ownerName || r.ownerPhone) && (
                  <p>
                    <span className="font-semibold text-slate-900 dark:text-white">Egasi:</span> {r.ownerName ?? "hisobsiz ariza"}
                    {r.ownerPhone && (
                      <>
                        {" · "}
                        <a href={tel(r.ownerPhone)} className="font-mono text-blue-700 underline-offset-4 hover:underline dark:text-blue-300">
                          {r.ownerPhone}
                        </a>
                      </>
                    )}
                  </p>
                )}
                {r.message && <p className="text-slate-600 dark:text-slate-400">📝 {r.message}</p>}
              </div>
              <button type="button" disabled={busyId === r.id} onClick={() => void close(r.id)} className={BTN_PRIMARY}>
                <Check aria-hidden className="h-3.5 w-3.5" /> Hal qilindi
              </button>
            </li>
          ))}
        </ul>
      )}
    </AdminSection>
  );
}
