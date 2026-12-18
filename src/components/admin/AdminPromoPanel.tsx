"use client";

import { useEffect, useState } from "react";
import { Gift } from "lucide-react";
import { ADMIN_ITEM, AdminChip, AdminSection, BTN_PRIMARY } from "./AdminUi";

type Audience = "USER" | "PARTNER";
type Promos = Record<Audience, number>;

const AUDIENCES: { key: Audience; title: string; hint: string }[] = [
  { key: "USER", title: "Foydalanuvchilar", hint: "Telefon egalari" },
  { key: "PARTNER", title: "Do'konlar", hint: "Telefon do'konlari, onlayn do'konlar, nasiya savdo" },
];
const QUICK = [0, 25, 50, 100];
const som = (n: number) => n.toLocaleString("ru-RU").replace(/,/g, " ");

/**
 * "Aksiya": every Payme / Click top-up gets this percent on top, per audience. 0 turns it off.
 * The bonus is credited with the payment itself and taken back if Payme cancels it.
 */
export function AdminPromoPanel() {
  const [promos, setPromos] = useState<Promos | null>(null);
  const [draft, setDraft] = useState<Promos>({ USER: 0, PARTNER: 0 });
  const [busy, setBusy] = useState<Audience | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    void fetch("/api/admin/promo", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((p: Promos | null) => {
        if (!p) return;
        setPromos(p);
        setDraft(p);
      });
  }, []);

  const save = async (audience: Audience) => {
    setBusy(audience);
    const res = await fetch("/api/admin/promo", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ audience, percent: draft[audience] }),
    }).catch(() => null);
    setBusy(null);
    if (!res?.ok) return setMessage({ ok: false, text: "Saqlab bo'lmadi: foiz 0 dan 100 gacha butun son bo'lsin." });
    const next = (await res.json()) as Promos;
    setPromos(next);
    setDraft(next);
    setMessage({ ok: true, text: next[audience] > 0 ? `Aksiya yoqildi: +${next[audience]}%` : "Aksiya o'chirildi" });
  };

  return (
    <AdminSection id="admin-promo" title="Aksiya: to'ldirishga bonus" icon={Gift} iconClassName="text-amber-600 dark:text-amber-400">
      <p className="text-sm text-slate-600 dark:text-slate-400">
        Payme yoki Click orqali hamyon to&apos;ldirilganda, to&apos;langan summaning shu foizi qo&apos;shib beriladi. Masalan, 50% da
        10 000 so&apos;m to&apos;lasa, hamyonga 15 000 so&apos;m tushadi. 0% aksiyani o&apos;chiradi.
      </p>
      {!promos ? (
        <p className="text-sm text-slate-500">Yuklanmoqda...</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {AUDIENCES.map((a) => {
            const percent = draft[a.key];
            return (
              <div key={a.key} className={`${ADMIN_ITEM} space-y-3`}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-slate-100">{a.title}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{a.hint}</p>
                  </div>
                  <AdminChip tone={promos[a.key] > 0 ? "emerald" : "slate"}>{promos[a.key] > 0 ? `+${promos[a.key]}%` : "o'chiq"}</AdminChip>
                </div>
                <div className="flex flex-wrap gap-2" role="group" aria-label={`${a.title}: tezkor foiz`}>
                  {QUICK.map((q) => (
                    <button
                      key={q}
                      type="button"
                      aria-pressed={percent === q}
                      onClick={() => setDraft((d) => ({ ...d, [a.key]: q }))}
                      className={`min-h-11 rounded-full px-4 text-sm font-semibold transition ${
                        percent === q ? "bg-blue-600 text-white" : "bg-white text-slate-800 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-200"
                      }`}
                    >
                      {q === 0 ? "O'chiq" : `${q}%`}
                    </button>
                  ))}
                </div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Foiz (0–100)
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={100}
                    step={1}
                    value={percent}
                    onChange={(e) => setDraft((d) => ({ ...d, [a.key]: Math.trunc(Number(e.target.value)) || 0 }))}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                  />
                </label>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  10 000 so&apos;m to&apos;lovga: +{som(Math.floor((10_000 * percent) / 100))} so&apos;m
                </p>
                <button type="button" disabled={busy !== null || percent === promos[a.key]} onClick={() => void save(a.key)} className={`${BTN_PRIMARY} w-full`}>
                  {busy === a.key ? "Saqlanmoqda..." : "Saqlash"}
                </button>
              </div>
            );
          })}
        </div>
      )}
      {message && (
        <p role="status" className={`text-sm font-semibold ${message.ok ? "text-emerald-700 dark:text-emerald-300" : "text-rose-700 dark:text-rose-300"}`}>
          {message.text}
        </p>
      )}
    </AdminSection>
  );
}
