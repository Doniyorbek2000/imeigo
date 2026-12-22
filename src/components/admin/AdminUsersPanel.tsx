"use client";

import { useCallback, useEffect, useState } from "react";
import { Bot, Download, Loader2, Search, Smartphone, Users, Wallet } from "lucide-react";
import type { AdminCounts, AdminUserRow } from "@/lib/admin-users";
import { ADMIN_ITEM, AdminChip, AdminSection, BTN_NEUTRAL_SOFT } from "./AdminUi";

// shortcut: admin-only screens are in Uzbek only (one operator); move to i18n if other-language admins appear.
const ROLE_UZ: Record<AdminUserRow["role"], string> = { USER: "Telefon egasi", PARTNER: "Do'kon", ADMIN: "Admin" };
const ROLE_TONE: Record<AdminUserRow["role"], "slate" | "emerald" | "amber"> = { USER: "slate", PARTNER: "emerald", ADMIN: "amber" };

const INPUT =
  "min-h-11 rounded-2xl border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-500/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white";

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/** Registered users and their saved phones, with search; counts on top. */
export function AdminUsersPanel() {
  const [counts, setCounts] = useState<AdminCounts | null>(null);
  const [users, setUsers] = useState<AdminUserRow[] | null>(null);
  const [q, setQ] = useState("");
  const [role, setRole] = useState<"" | AdminUserRow["role"]>("");
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async (query: string, roleFilter: string) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query) params.set("q", query);
      if (roleFilter) params.set("role", roleFilter);
      const res = await fetch(`/api/admin/users?${params}`, { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { counts: AdminCounts; users: AdminUserRow[] };
      setCounts(data.counts);
      setUsers(data.users);
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  // Debounced search: one request after typing stops.
  // Admin credit after a payment made outside the app (cash, bank transfer); a negative amount corrects a mistake.
  const topUp = async (u: AdminUserRow) => {
    const raw = window.prompt(`${u.name}: hamyonga qancha so'm qo'shilsin? (ayirish uchun minus bilan)`, "50000");
    if (raw === null) return;
    const amount = Number(raw.replace(/[\s,]/g, ""));
    if (!Number.isInteger(amount) || amount === 0) return void window.alert("Summa butun son bo'lsin.");
    const res = await fetch("/api/admin/wallet", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: u.id, amount }),
    }).catch(() => null);
    if (!res?.ok) return void window.alert(res?.status === 409 ? "Balansda buncha mablag' yo'q." : "To'ldirib bo'lmadi.");
    await load(q.trim(), role);
  };

  // The download uses the same search and role as the list on screen, but has no 200-row cap.
  const exportParams = new URLSearchParams({ ...(q.trim() ? { q: q.trim() } : {}), ...(role ? { role } : {}) }).toString();

  useEffect(() => {
    const timer = setTimeout(() => void load(q.trim(), role), 300);
    return () => clearTimeout(timer);
  }, [q, role, load]);

  return (
    <AdminSection
      id="admin-users-title"
      title="Ro'yxatdan o'tganlar"
      icon={Users}
      chip={counts ? <AdminChip tone="slate">{counts.users}</AdminChip> : undefined}
    >
      {counts && (
        <dl className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
          {[
            ["Telefon egalari", counts.owners],
            ["Do'konlar", counts.stores],
            ["Saqlangan telefonlar", counts.phones],
            ["Bugun ro'yxatdan o'tgan", counts.usersToday],
            ["Telegram ulangan", counts.telegramLinked],
            ["Adminlar", counts.admins],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800">
              <dt className="text-slate-600 dark:text-slate-400">{label}</dt>
              <dd className="font-display text-lg font-bold tabular-nums text-slate-900 dark:text-white">{value}</dd>
            </div>
          ))}
        </dl>
      )}

      <div className="flex flex-col gap-2 sm:flex-row">
        <label className="relative flex-1">
          <span className="sr-only">Qidirish</span>
          <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Ism, telefon, email, do'kon yoki IMEI"
            className={`${INPUT} w-full pl-9`}
          />
        </label>
        <label>
          <span className="sr-only">Rol</span>
          <select value={role} onChange={(e) => setRole(e.target.value as typeof role)} className={`${INPUT} w-full sm:w-auto`}>
            <option value="">Barcha rollar</option>
            <option value="USER">Telefon egalari</option>
            <option value="PARTNER">Do'konlar</option>
            <option value="ADMIN">Adminlar</option>
          </select>
        </label>
        <a href={`/api/admin/users/export?${exportParams}`} download className={BTN_NEUTRAL_SOFT}>
          <Download aria-hidden className="h-3.5 w-3.5" /> Ro'yxatni yuklab olish (Excel)
        </a>
      </div>

      {failed && (
        <p role="alert" className="text-sm font-semibold text-rose-700 dark:text-rose-300">
          Ro'yxatni yuklab bo'lmadi.
        </p>
      )}
      {users === null ? (
        <p className="flex items-center gap-2 text-sm text-slate-500">
          <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> Yuklanmoqda…
        </p>
      ) : users.length === 0 ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">Hech kim topilmadi.</p>
      ) : (
        <ul className={`space-y-2 ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
          {users.map((u) => (
            <li key={u.id} className={ADMIN_ITEM}>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-semibold text-slate-900 dark:text-white">{u.name}</span>
                <AdminChip tone={ROLE_TONE[u.role]}>{ROLE_UZ[u.role]}</AdminChip>
                {u.telegramLinked && (
                  <AdminChip tone="slate">
                    <Bot aria-hidden className="h-3 w-3" /> Telegram
                  </AdminChip>
                )}
                <span className="ml-auto text-xs tabular-nums text-slate-500 dark:text-slate-400">{formatDate(u.createdAt)}</span>
              </div>
              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-slate-700 dark:text-slate-300">
                {u.phone && (
                  <a href={`tel:${u.phone.replace(/[^\d+]/g, "")}`} className="font-mono text-blue-700 underline-offset-4 hover:underline dark:text-blue-300">
                    {u.phone}
                  </a>
                )}
                {u.email && <span>{u.email}</span>}
                {u.storeName && <span>🏪 {u.storeName}</span>}
                {u.role !== "ADMIN" && (
                  <button
                    type="button"
                    onClick={() => void topUp(u)}
                    className="inline-flex min-h-8 items-center gap-1 rounded-full bg-emerald-100 px-2.5 font-semibold tabular-nums text-emerald-800 hover:bg-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-200"
                  >
                    <Wallet aria-hidden className="h-3 w-3" /> {u.walletBalance.toLocaleString("ru-RU")} so'm · to'ldirish
                  </button>
                )}
              </div>
              {u.phones.length > 0 && (
                <details className="mt-2 text-xs">
                  <summary className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
                    <Smartphone aria-hidden className="h-3.5 w-3.5" /> Telefonlari: {u.phones.length}
                  </summary>
                  <ul className="mt-1 space-y-1">
                    {u.phones.map((p) => (
                      <li key={p.imei} className="rounded-lg bg-white px-3 py-2 dark:bg-slate-900">
                        <span className="font-mono tabular-nums text-slate-900 dark:text-white">{p.imei}</span>
                        {p.imei2 && <span className="font-mono tabular-nums text-slate-500"> · {p.imei2}</span>}
                        {(p.label || p.model) && <span className="text-slate-600 dark:text-slate-400"> · {p.label ?? p.model}</span>}
                        {p.reported && <span className="font-semibold text-rose-700 dark:text-rose-300"> · ariza ochiq</span>}
                        {p.holderName && (
                          <div className="text-slate-700 dark:text-slate-300">
                            Egasi: {p.holderName}
                            {p.holderPhone && ` · ${p.holderPhone}`}
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </li>
          ))}
        </ul>
      )}
    </AdminSection>
  );
}
