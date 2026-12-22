"use client";

import { useState, type FormEvent } from "react";
import { Search, Smartphone } from "lucide-react";
import type { lookupImeiForAdmin } from "@/lib/admin-users";
import type { AdminStatus } from "@/lib/phone-status";
import { ADMIN_ITEM, AdminChip, AdminSection, BTN_DANGER_SOFT, BTN_NEUTRAL_SOFT, BTN_PRIMARY } from "./AdminUi";

// shortcut: admin-only screen, Uzbek only like the rest of the new admin panels; add i18n if admins need other languages.

type Lookup = Awaited<ReturnType<typeof lookupImeiForAdmin>> & { imei: string };

const ACTIONS: { status: AdminStatus; label: string; className: string }[] = [
  { status: "STOLEN", label: "🔴 O'g'irlangan", className: BTN_DANGER_SOFT },
  { status: "LOST", label: "🟠 Yo'qolgan", className: BTN_DANGER_SOFT },
  { status: "INSTALLMENT", label: "💳 Kredit / nasiya", className: BTN_NEUTRAL_SOFT },
  { status: "MDM_LOCKED", label: "🔒 Do'kon bloki", className: BTN_NEUTRAL_SOFT },
  { status: "CLEAN", label: "🟢 Faolsizlantirish (tozalash)", className: BTN_PRIMARY },
];

/** Find a phone by IMEI, see everything about it, and set its status (stolen, lost, credit, store block, clean). */
export function AdminImeiPanel() {
  const [query, setQuery] = useState("");
  const [info, setInfo] = useState<Lookup | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const load = async (imei: string) => {
    const res = await fetch(`/api/admin/imei?imei=${encodeURIComponent(imei)}`, { cache: "no-store" });
    if (res.status === 400) throw new Error("IMEI noto'g'ri: 15 xonali raqamni kiriting.");
    if (!res.ok) throw new Error("Ma'lumotni yuklab bo'lmadi.");
    setInfo((await res.json()) as Lookup);
  };

  const search = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      await load(query.trim());
    } catch (err) {
      setInfo(null);
      setMessage({ tone: "error", text: err instanceof Error ? err.message : "Xatolik." });
    } finally {
      setBusy(false);
    }
  };

  const setStatus = async (status: AdminStatus, label: string) => {
    if (!info || !window.confirm(`IMEI ${info.imei} holati: ${label}. Ochiq yozuvlar yopiladi. Davom etasizmi?`)) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/imei", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imei: info.imei, status }),
      });
      if (!res.ok) throw new Error(String(res.status));
      await load(info.imei);
      setMessage({ tone: "ok", text: `Holat o'rnatildi: ${label}` });
    } catch {
      setMessage({ tone: "error", text: "Holatni o'zgartirib bo'lmadi. Qayta urinib ko'ring." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminSection id="admin-imei-title" title="Telefonni IMEI bo'yicha boshqarish" icon={Smartphone}>
      <form onSubmit={search} className="flex flex-col gap-2 sm:flex-row">
        <label htmlFor="admin-imei-q" className="sr-only">
          IMEI
        </label>
        <input
          id="admin-imei-q"
          inputMode="numeric"
          autoComplete="off"
          maxLength={20}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="15 xonali IMEI"
          className="min-h-11 flex-1 rounded-2xl border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
        />
        <button type="submit" disabled={busy || query.trim().length < 15} className={BTN_PRIMARY}>
          <Search aria-hidden className="h-3.5 w-3.5" /> Topish
        </button>
      </form>

      {message && (
        <p role={message.tone === "error" ? "alert" : "status"} className={`text-sm font-semibold ${message.tone === "error" ? "text-rose-700 dark:text-rose-300" : "text-emerald-700 dark:text-emerald-300"}`}>
          {message.text}
        </p>
      )}

      {info && (
        <div className={`${ADMIN_ITEM} space-y-3 text-xs text-slate-700 dark:text-slate-300 ${busy ? "opacity-60" : ""}`}>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white">{info.imei}</span>
            <AdminChip tone="slate">{info.checks} marta tekshirilgan</AdminChip>
          </div>

          <div>
            <p className="font-semibold text-slate-900 dark:text-white">Yozuvlar</p>
            {info.records.length === 0 ? (
              <p>Bazada yozuv yo'q.</p>
            ) : (
              <ul className="mt-1 space-y-1">
                {info.records.map((r, i) => (
                  <li key={`${r.createdAt}-${i}`} className="flex flex-wrap items-center gap-2">
                    <AdminChip tone={r.moderationStatus === "APPROVED" ? "rose" : "slate"}>{r.status}</AdminChip>
                    <span>
                      {r.moderationStatus} · {r.storeName ?? r.sourceType}
                      {r.contactInfo ? ` · ${r.contactInfo}` : ""} · {r.createdAt.slice(0, 10)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <p className="font-semibold text-slate-900 dark:text-white">Saqlagan hisoblar</p>
            {info.owners.length === 0 ? (
              <p>Hech kim saqlamagan.</p>
            ) : (
              <ul className="mt-1 space-y-1">
                {info.owners.map((o, i) => (
                  <li key={i}>
                    {o.name}
                    {o.phone ? ` · ${o.phone}` : ""}
                    {o.holderName ? ` · egasi: ${o.holderName}${o.holderPhone ? `, ${o.holderPhone}` : ""}` : ""}
                    {o.backupPhone ? ` · 2-SIM: ${o.backupPhone}` : ""}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {info.found.length > 0 && (
            <div>
              <p className="font-semibold text-slate-900 dark:text-white">Topilgan xabarlari</p>
              <ul className="mt-1 space-y-1">
                {info.found.map((f, i) => (
                  <li key={i}>
                    {f.finderName} · {f.finderPhone} · {f.status} · {f.createdAt.slice(0, 10)}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex flex-wrap gap-2 pt-1">
            {ACTIONS.map((a) => (
              <button key={a.status} type="button" disabled={busy} onClick={() => void setStatus(a.status, a.label)} className={a.className}>
                {a.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </AdminSection>
  );
}
