"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Ticket } from "lucide-react";
import type { PromoCodeAudience, PromoCodeKind, StoredPromoCode } from "@/lib/promo-code";
import { ADMIN_ITEM, AdminChip, AdminSection, BTN_NEUTRAL_SOFT, BTN_PRIMARY } from "./AdminUi";

const som = (n: number) => n.toLocaleString("ru-RU").replace(/,/g, " ");
const INPUT =
  "mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100";
const LABEL = "block text-xs font-semibold text-slate-700 dark:text-slate-300";
const AUDIENCE: Record<PromoCodeAudience, string> = { ALL: "Hamma", USER: "Foydalanuvchilar", PARTNER: "Do'konlar" };
const ERRORS: Record<string, string> = {
  BAD_CODE: "Kod: 3–32 ta lotin harf, raqam, - yoki _",
  BAD_VALUE: "Qiymat noto'g'ri: foiz 1–100, summa 1 dan katta",
  BAD_MAX_USES: "Necha marta: 1 yoki undan ko'p, yoki bo'sh",
  BAD_EXPIRES: "Muddat sanasi noto'g'ri",
  CODE_TAKEN: "Bunday kod allaqachon bor",
};

const describe = (c: StoredPromoCode) => (c.kind === "AMOUNT" ? `+${som(c.value)} so'm darhol` : `keyingi to'ldirishga +${c.value}%`);

/** Promo codes: the admin makes a code; an account types it once in the wallet and gets so'm or a top-up percent. */
export function AdminPromoCodes() {
  const [codes, setCodes] = useState<StoredPromoCode[] | null>(null);
  const [form, setForm] = useState({ code: "", kind: "PERCENT" as PromoCodeKind, value: "50", audience: "ALL" as PromoCodeAudience, maxUses: "", expiresAt: "" });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    void fetch("/api/admin/promo-codes", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((list: StoredPromoCode[] | null) => setCodes(list ?? []));
  }, []);

  const send = async (method: "POST" | "PATCH", body: object, okText: string) => {
    setBusy(true);
    const res = await fetch("/api/admin/promo-codes", { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    setBusy(false);
    const data = (await res?.json().catch(() => null)) as StoredPromoCode[] | { error?: string } | null;
    if (!res?.ok || !Array.isArray(data)) {
      const code = data && !Array.isArray(data) ? data.error : undefined;
      setMessage({ ok: false, text: (code && ERRORS[code]) || "Saqlab bo'lmadi. Qayta urinib ko'ring." });
      return false;
    }
    setCodes(data);
    setMessage({ ok: true, text: okText });
    return true;
  };

  const create = async (e: FormEvent) => {
    e.preventDefault();
    const body = {
      code: form.code,
      kind: form.kind,
      value: Number(form.value),
      audience: form.audience,
      maxUses: form.maxUses ? Number(form.maxUses) : null,
      // End of the chosen day in Tashkent (UTC+5).
      expiresAt: form.expiresAt ? `${form.expiresAt}T23:59:59+05:00` : null,
    };
    if (await send("POST", body, `Promokod yaratildi: ${form.code.toUpperCase()}`)) setForm((f) => ({ ...f, code: "" }));
  };

  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));

  return (
    <AdminSection id="admin-promo-codes" title="Promokodlar" icon={Ticket} iconClassName="text-amber-600 dark:text-amber-400">
      <p className="text-sm text-slate-600 dark:text-slate-400">
        Foydalanuvchi kodni hamyon sahifasida kiritadi, har bir kod bir hisobga bir marta. &quot;So&apos;m&quot; turi pulni darhol qo&apos;shadi,
        &quot;Foiz&quot; turi keyingi Payme/Click to&apos;ldirishga qo&apos;shimcha foiz beradi.
      </p>

      <form onSubmit={create} className={`${ADMIN_ITEM} grid gap-3 sm:grid-cols-2`}>
        <label className={LABEL}>
          Kod
          <input value={form.code} onChange={set("code")} required maxLength={32} placeholder="YANGIYIL50" autoCapitalize="characters" className={`${INPUT} uppercase`} />
        </label>
        <label className={LABEL}>
          Turi
          <select value={form.kind} onChange={set("kind")} className={INPUT}>
            <option value="PERCENT">Foiz: keyingi to&apos;ldirishga +%</option>
            <option value="AMOUNT">So&apos;m: hamyonga darhol</option>
          </select>
        </label>
        <label className={LABEL}>
          {form.kind === "PERCENT" ? "Foiz (1–100)" : "Summa (so'm)"}
          <input type="number" inputMode="numeric" min={1} max={form.kind === "PERCENT" ? 100 : undefined} value={form.value} onChange={set("value")} required className={INPUT} />
        </label>
        <label className={LABEL}>
          Kimlar uchun
          <select value={form.audience} onChange={set("audience")} className={INPUT}>
            {(Object.keys(AUDIENCE) as PromoCodeAudience[]).map((a) => (
              <option key={a} value={a}>
                {AUDIENCE[a]}
              </option>
            ))}
          </select>
        </label>
        <label className={LABEL}>
          Necha kishi ishlata oladi (bo&apos;sh = cheklanmagan)
          <input type="number" inputMode="numeric" min={1} value={form.maxUses} onChange={set("maxUses")} className={INPUT} />
        </label>
        <label className={LABEL}>
          Amal qilish muddati (bo&apos;sh = muddatsiz)
          <input type="date" value={form.expiresAt} onChange={set("expiresAt")} className={INPUT} />
        </label>
        <button type="submit" disabled={busy} className={`${BTN_PRIMARY} sm:col-span-2`}>
          {busy ? "Saqlanmoqda..." : "Promokod yaratish"}
        </button>
      </form>

      {message && (
        <p role="status" className={`text-sm font-semibold ${message.ok ? "text-emerald-700 dark:text-emerald-300" : "text-rose-700 dark:text-rose-300"}`}>
          {message.text}
        </p>
      )}

      {codes === null ? (
        <p className="text-sm text-slate-500">Yuklanmoqda...</p>
      ) : codes.length === 0 ? (
        <p className="text-sm text-slate-600 dark:text-slate-400">Hali promokod yo&apos;q.</p>
      ) : (
        <ul className="space-y-2">
          {codes.map((c) => {
            const expired = c.expiresAt !== null && new Date(c.expiresAt).getTime() < Date.now();
            const usedUp = c.maxUses !== null && c.usedCount >= c.maxUses;
            const live = c.active && !expired && !usedUp;
            return (
              <li key={c.code} className={`${ADMIN_ITEM} flex flex-wrap items-center gap-x-3 gap-y-2`}>
                <span className="font-mono text-base font-bold text-slate-900 dark:text-slate-100">{c.code}</span>
                <AdminChip tone={live ? "emerald" : "slate"}>{!c.active ? "o'chirilgan" : expired ? "muddati o'tgan" : usedUp ? "tugagan" : "faol"}</AdminChip>
                <span className="order-last basis-full text-sm text-slate-700 sm:order-none sm:basis-0 sm:min-w-0 sm:flex-1 dark:text-slate-300">
                  {describe(c)} · {AUDIENCE[c.audience]} · {c.usedCount}
                  {c.maxUses !== null ? `/${c.maxUses}` : ""} marta
                  {c.expiresAt ? ` · ${new Date(c.expiresAt).toLocaleDateString("ru-RU")} gacha` : ""}
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void send("PATCH", { code: c.code, active: !c.active }, c.active ? `${c.code} o'chirildi` : `${c.code} yoqildi`)}
                  className={`${BTN_NEUTRAL_SOFT} ml-auto sm:ml-0`}
                >
                  {c.active ? "O'chirish" : "Yoqish"}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </AdminSection>
  );
}
