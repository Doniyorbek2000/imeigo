"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { BASE_PATH } from "@/lib/base-path";

type View = {
  payme: boolean;
  click: boolean;
  paymeMerchantId: string | null;
  clickServiceId: string | null;
  clickMerchantId: string | null;
  paymeUrl: string;
  clickUrl: string;
};

const FIELDS = [
  { key: "paymeMerchantId", label: "Payme merchant ID", secret: false },
  { key: "paymeKey", label: "Payme kaliti (KEY)", secret: true },
  { key: "clickServiceId", label: "Click service ID", secret: false },
  { key: "clickMerchantId", label: "Click merchant ID", secret: false },
  { key: "clickSecretKey", label: "Click secret key", secret: true },
] as const;

/**
 * The store's own Payme / Click: buyers pay the store directly from the IMEI app, and each payment closes
 * the schedule entry by itself. Keys are write-only: an empty secret field keeps the saved one.
 */
export function GatewaySettings() {
  const [view, setView] = useState<View | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [isBusy, setIsBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    void fetch(`${BASE_PATH}/api/dashboard/gateway`)
      .then((r) => (r.ok ? r.json() : null))
      .then((v: View | null) => {
        if (!v) return;
        setView(v);
        setForm({ paymeMerchantId: v.paymeMerchantId ?? "", clickServiceId: v.clickServiceId ?? "", clickMerchantId: v.clickMerchantId ?? "" });
      });
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsBusy(true);
    // Secrets go only when typed, so saving the ids never wipes a stored key.
    const body = Object.fromEntries(FIELDS.filter((f) => !f.secret || form[f.key]).map((f) => [f.key, form[f.key] ?? ""]));
    const res = await fetch(`${BASE_PATH}/api/dashboard/gateway`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => null);
    setIsBusy(false);
    const json = res ? await res.json().catch(() => ({})) : {};
    if (!res?.ok) return setMessage({ ok: false, text: json.error ?? "Saqlab bo'lmadi" });
    setView((v) => (v ? { ...v, ...json } : v));
    setForm((f) => ({ ...f, paymeKey: "", clickSecretKey: "" }));
    setMessage({ ok: true, text: "Saqlandi" });
  };

  if (!view) return <p className="text-sm text-muted">Yuklanmoqda...</p>;
  return (
    <form onSubmit={save} className="space-y-4">
      <p className="text-sm leading-5 text-muted">
        Xaridor IMEGO ilovasidan oylik to&apos;lovni to&apos;g&apos;ridan-to&apos;g&apos;ri sizning Payme yoki Click hisobingizga
        to&apos;laydi va to&apos;lov jadvali o&apos;zi yopiladi. Kabinetingizda quyidagi manzilni kiriting:
      </p>
      <dl className="space-y-2 rounded-xl bg-surface-2 p-3 text-xs">
        {[
          ["Payme endpoint", view.paymeUrl, view.payme],
          ["Click Prepare/Complete", view.clickUrl, view.click],
        ].map(([label, url, on]) => (
          <div key={label as string}>
            <dt className="flex items-center gap-1 font-semibold text-ink">
              {label}
              {on && <CheckCircle2 aria-label="Ulangan" className="h-3.5 w-3.5 text-ok-ink" />}
            </dt>
            <dd className="break-all font-mono text-muted">{url}</dd>
          </div>
        ))}
      </dl>
      <div className="grid gap-4 sm:grid-cols-2">
        {FIELDS.map((f) => (
          <div key={f.key}>
            <label htmlFor={`gw-${f.key}`} className="field-label">{f.label}</label>
            <input
              id={`gw-${f.key}`}
              className="input-field"
              type={f.secret ? "password" : "text"}
              // Chrome ignores "off" on a password field and fills in the saved panel login; "new-password" stops it.
              autoComplete={f.secret ? "new-password" : "off"}
              placeholder={f.secret && (f.key === "paymeKey" ? view.payme : view.click) ? "Saqlangan (o'zgartirish uchun yozing)" : ""}
              value={form[f.key] ?? ""}
              onChange={(e) => setForm((prev) => ({ ...prev, [f.key]: e.target.value }))}
            />
          </div>
        ))}
      </div>
      {message && (
        <p role="status" className={`text-sm font-semibold ${message.ok ? "text-ok-ink" : "text-bad-ink"}`}>
          {message.text}
        </p>
      )}
      <button type="submit" disabled={isBusy} className="btn-primary">
        {isBusy && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
        Saqlash
      </button>
    </form>
  );
}
