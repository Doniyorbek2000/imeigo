"use client";

import { useState } from "react";
import { Hash, Plus, Smartphone, Tag } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { AuthError, AuthField, SubmitButton } from "@/components/auth/AuthFields";
import { BarcodeScanButton } from "@/components/BarcodeScanButton";
import { ownerRequest } from "./api";

const EMPTY = { imei: "", imei2: "", serialNumber: "", label: "" };
const digitsOnly = (v: string) => v.replace(/[^\d\s-]/g, "");
// Kit: IMEI and serial numbers in Red Hat Mono with tabular figures.
const MONO = "[&_input]:font-mono [&_input]:font-semibold [&_input]:tracking-[0.5px] [&_input]:tabular-nums";

/** Saves one phone; the box scanner fills both IMEIs at once. */
export function AddPhoneForm({ onAdded }: { onAdded: () => Promise<void> }) {
  const { t } = useApp();
  const m = t.myPhones;
  const [form, setForm] = useState(EMPTY);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<{ message: string; nonce: number } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    const err = await ownerRequest("/api/my-phones", "POST", form);
    setIsSaving(false);
    if (err) {
      setError((prev) => ({ message: m.errors[err] ?? m.errors.GENERIC, nonce: (prev?.nonce ?? 0) + 1 }));
      return;
    }
    setError(null);
    setForm(EMPTY);
    await onAdded();
  };

  return (
    <section
      aria-labelledby="add-phone-title"
      className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="add-phone-title" className="flex items-center gap-3 text-lg font-semibold leading-6 text-slate-900 dark:text-slate-100">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">
            <Plus aria-hidden className="h-5 w-5" />
          </span>
          {m.addTitle}
        </h2>
        <BarcodeScanButton
          onDetected={(imeis) => setForm((f) => ({ ...f, imei: imeis[0] ?? f.imei, imei2: imeis[1] ?? f.imei2 }))}
        />
      </div>

      <form onSubmit={handleSubmit} className="mt-4 grid gap-4 sm:grid-cols-2">
        <AuthField
          label={m.imeiLabel}
          icon={Smartphone}
          hint={m.imeiHint}
          inputMode="numeric"
          autoComplete="off"
          required
          maxLength={19}
          value={form.imei}
          onChange={(e) => setForm((f) => ({ ...f, imei: digitsOnly(e.target.value) }))}
          className={MONO}
        />
        <AuthField
          label={m.imei2Label}
          icon={Smartphone}
          inputMode="numeric"
          autoComplete="off"
          maxLength={19}
          value={form.imei2}
          onChange={(e) => setForm((f) => ({ ...f, imei2: digitsOnly(e.target.value) }))}
          className={MONO}
        />
        <AuthField
          label={m.serialLabel}
          icon={Hash}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={24}
          value={form.serialNumber}
          onChange={(e) => setForm((f) => ({ ...f, serialNumber: e.target.value.toUpperCase() }))}
          className={MONO}
        />
        <AuthField
          label={m.labelLabel}
          icon={Tag}
          placeholder={m.labelPlaceholder}
          maxLength={40}
          value={form.label}
          onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
        />
        <div className="space-y-3 sm:col-span-2">
          <AuthError message={error?.message ?? null} nonce={error?.nonce ?? 0} />
          <SubmitButton isLoading={isSaving} label={m.addBtn} loadingLabel={m.loading} icon={Plus} />
        </div>
      </form>
    </section>
  );
}
