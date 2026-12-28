"use client";

import { useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { errorText } from "@/components/ui";
import { BASE_PATH } from "@/lib/base-path";

export function LeadForm({ storeId, storeName, city }: { storeId: string; storeName: string; city: string }) {
  const [form, setForm] = useState({ name: "", phone: "", note: "" });
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [error, setError] = useState("");
  const field = (key: keyof typeof form) => ({
    id: `lead-${key}`, className: "input-field", value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [key]: e.target.value })),
  });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState("busy");
    setError("");
    try {
      const res = await fetch(`${BASE_PATH}/api/lead/${encodeURIComponent(storeId)}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, consent }),
      });
      if (res.ok) return setState("sent");
      setError(await errorText(res));
    } catch {
      setError("Internet bilan aloqa yo'q. Qayta urinib ko'ring.");
    }
    setState("idle");
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="card w-full max-w-md space-y-5 rounded-3xl p-6 shadow-xl sm:p-8">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-ink">{storeName}</h1>
          <p className="mt-1 text-sm text-muted">{city}. Raqamingizni qoldiring, do&apos;kon siz bilan bog&apos;lanadi.</p>
        </div>
        {state === "sent" ? (
          <p role="status" className="flex items-center gap-3 rounded-2xl bg-ok-soft p-4 font-semibold text-ok-ink"><CheckCircle2 aria-hidden className="h-6 w-6 shrink-0" />Arizangiz qabul qilindi.</p>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <div><label htmlFor="lead-name" className="field-label">Ismingiz</label><input {...field("name")} required maxLength={80} autoComplete="name" /></div>
            <div><label htmlFor="lead-phone" className="field-label">Telefon raqamingiz</label><input {...field("phone")} required type="tel" inputMode="tel" autoComplete="tel" placeholder="+998 90 123 45 67" /></div>
            <div><label htmlFor="lead-note" className="field-label">Qaysi telefon kerak (ixtiyoriy)</label><textarea {...field("note")} rows={3} maxLength={300} /></div>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm leading-5 text-ink">
              <input type="checkbox" required checked={consent} onChange={(e) => setConsent(e.target.checked)} className="h-5 w-5 shrink-0 accent-accent" />
              Ismim va raqamim shu do&apos;konga berilishiga roziman
            </label>
            {error && <p role="alert" className="text-sm font-medium text-bad">{error}</p>}
            <button type="submit" disabled={state === "busy"} aria-busy={state === "busy"} className="btn-primary w-full">
              {state === "busy" && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
              Ariza qoldirish
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
