"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, SearchX, X } from "lucide-react";
import type { StoredLostTicket } from "@/lib/lost-ticket";
import { ADMIN_ITEM, AdminChip, AdminSection, BTN_NEUTRAL_SOFT, BTN_PRIMARY } from "./AdminUi";

const tel = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;

/**
 * Stolen/lost reports sent without an IMEI and not matched to a saved phone by number. The admin calls the owner,
 * finds the IMEI (box, receipt, operator, Google/Apple account) and enters it: the report is published at once.
 */
export function AdminLostTicketsPanel() {
  const [tickets, setTickets] = useState<StoredLostTicket[] | null>(null);
  const [imeis, setImeis] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/lost-tickets", { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      setTickets(((await res.json()) as { tickets: StoredLostTicket[] }).tickets);
    } catch {
      setError("IMEI'siz arizalarni yuklab bo'lmadi.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const act = async (id: string, body: { imei: string } | { close: true }) => {
    setBusyId(id);
    setError(null);
    try {
      const res = await fetch(`/api/admin/lost-tickets/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.status === 400) throw new Error("IMEI noto'g'ri: 15 raqam va nazorat raqamini tekshiring.");
      if (!res.ok) throw new Error("Saqlab bo'lmadi. Qayta urinib ko'ring.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Saqlab bo'lmadi.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AdminSection
      id="admin-lost-tickets-title"
      title="IMEI'siz arizalar"
      icon={SearchX}
      iconClassName="text-rose-600 dark:text-rose-400"
      chip={tickets ? <AdminChip tone={tickets.length > 0 ? "amber" : "slate"}>{tickets.length}</AdminChip> : undefined}
    >
      {error && (
        <p role="alert" className="text-sm font-semibold text-rose-700 dark:text-rose-300">
          {error}
        </p>
      )}
      {tickets?.length === 0 && <p className="text-sm text-slate-500 dark:text-slate-400">Ochiq ariza yo'q.</p>}
      {tickets && tickets.length > 0 && (
        <ul className="space-y-2">
          {tickets.map((t) => (
            <li key={t.id} className={`${ADMIN_ITEM} space-y-3 ${busyId === t.id ? "opacity-60" : ""}`}>
              <div className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">{t.model}</span>
                  <AdminChip tone="rose">{t.status === "STOLEN" ? "O'g'irlangan" : "Yo'qolgan"}</AdminChip>
                  <span className="text-slate-500 dark:text-slate-400">{new Date(t.createdAt).toLocaleString("ru-RU")}</span>
                </div>
                <p>
                  <span className="font-semibold text-slate-900 dark:text-white">{t.ownerName}</span>
                  {" · "}
                  <a href={tel(t.phone)} className="font-mono text-blue-700 underline-offset-4 hover:underline dark:text-blue-300">
                    {t.phone}
                  </a>
                  {t.extraPhone && (
                    <>
                      {" · "}
                      <a href={tel(t.extraPhone)} className="font-mono text-blue-700 underline-offset-4 hover:underline dark:text-blue-300">
                        {t.extraPhone}
                      </a>
                    </>
                  )}
                </p>
                <p className="text-slate-600 dark:text-slate-400">📝 {t.description}</p>
                {t.caseNumber && <p>IIB: {t.caseNumber}</p>}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void act(t.id, { imei: imeis[t.id] ?? "" });
                }}
                className="flex flex-col gap-2 sm:flex-row"
              >
                <input
                  aria-label={`${t.model}: topilgan IMEI`}
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={19}
                  placeholder="Topilgan IMEI"
                  value={imeis[t.id] ?? ""}
                  onChange={(e) => setImeis((m) => ({ ...m, [t.id]: e.target.value.replace(/[^\d\s-]/g, "") }))}
                  className="min-h-10 flex-1 rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm tabular-nums text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-white"
                />
                <button type="submit" disabled={busyId === t.id} className={BTN_PRIMARY}>
                  <Check aria-hidden className="h-3.5 w-3.5" /> Bazaga qo'shish
                </button>
                <button type="button" disabled={busyId === t.id} onClick={() => void act(t.id, { close: true })} className={BTN_NEUTRAL_SOFT}>
                  <X aria-hidden className="h-3.5 w-3.5" /> Yopish
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </AdminSection>
  );
}
