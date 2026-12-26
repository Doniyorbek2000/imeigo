"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { BASE_PATH } from "@/lib/base-path";

const OPTIONS = [1, 3, 5, 7, 10, 15, 30];

/** Store's rule for late payers: off, or lock N days after the due day. */
export function AutoLockSettings({ days, overdueCount, onSaved }: {
  days: number | null;
  /** Unlocked phones that are already late: turning this on may lock them at once. */
  overdueCount: number;
  onSaved: () => Promise<void>;
}) {
  const [value, setValue] = useState(days === null ? "" : String(days));
  const [isBusy, setIsBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (value && overdueCount > 0 && !confirm(`${overdueCount} ta telefonda to'lov kechikkan. Muddati yetganlari darhol bloklanadi. Davom etilsinmi?`)) return;
    setIsBusy(true);
    const res = await fetch(`${BASE_PATH}/api/dashboard/auto-lock`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ days: value ? Number(value) : null }),
    }).catch(() => null);
    const json = res ? ((await res.json().catch(() => ({}))) as { error?: string }) : {};
    setIsBusy(false);
    if (!res?.ok) return setMessage({ ok: false, text: json.error ?? "Saqlab bo'lmadi. Internetni tekshiring." });
    setMessage({ ok: true, text: value ? "Saqlandi. Avtomatik bloklash yoqildi." : "Saqlandi. Avtomatik bloklash o'chirildi." });
    await onSaved();
  };

  return (
    <form onSubmit={save} className="space-y-4">
      <p className="text-sm leading-5 text-muted">
        To&apos;lov kechiksa telefon o&apos;zi bloklanadi, internetga ulanmagan bo&apos;lsa ham. To&apos;lov tushishi bilan ochiladi.
        Siz qo&apos;lda ochsangiz, mijozga yana shuncha kun muhlat beriladi.
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-56 flex-1 sm:max-w-xs">
          <label htmlFor="auto-lock-days" className="field-label">Qachon bloklansin</label>
          <select id="auto-lock-days" className="input-field" value={value} onChange={(e) => { setValue(e.target.value); setMessage(null); }}>
            <option value="">O&apos;chirilgan (faqat qo&apos;lda)</option>
            {OPTIONS.map((d) => (
              <option key={d} value={d}>To&apos;lov kunidan {d} kun o&apos;tgach</option>
            ))}
          </select>
        </div>
        <button type="submit" disabled={isBusy} aria-busy={isBusy} className="btn-primary">
          {isBusy && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
          Saqlash
        </button>
      </div>
      {message && <p role="status" className={`text-sm font-semibold ${message.ok ? "text-ok-ink" : "text-bad-ink"}`}>{message.text}</p>}
    </form>
  );
}
