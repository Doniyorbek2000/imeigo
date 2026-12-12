"use client";

import { useId, useState } from "react";
import { Check, Copy, Loader2, Store as StoreIcon } from "lucide-react";
import { BASE_PATH } from "@/lib/base-path";
import { Modal, errorText } from "@/components/ui";

type Login = { email: string; password: string };
type CreatedStore = { name: string; login: Login };

const EMPTY_FORM = { name: "", ownerName: "", phone: "", city: "Toshkent", credits: "10", email: "", password: "" };
type FormState = typeof EMPTY_FORM;

const FIELDS: Array<{
  key: keyof FormState;
  label: string;
  hint?: string;
  type?: string;
  inputMode?: "numeric" | "tel" | "email";
  autoComplete?: string;
  required?: boolean;
}> = [
  { key: "name", label: "Do'kon nomi", required: true },
  { key: "ownerName", label: "Do'kon egasi (F.I.Sh.)", required: true },
  { key: "phone", label: "Telefon", hint: "Masalan: 90 123 45 67", type: "tel", inputMode: "tel", required: true },
  { key: "city", label: "Shahar" },
  { key: "credits", label: "Litsenziya krediti", type: "number", inputMode: "numeric" },
  { key: "email", label: "Do'kon admini login (email)", type: "email", inputMode: "email", autoComplete: "off", required: true },
  { key: "password", label: "Parol", hint: "Bo'sh qoldirsangiz, tizim o'zi yaratadi (kamida 10 belgi)", type: "text", autoComplete: "new-password" },
];

/** Super admin form: creates a store with its admin login, then shows the login once to hand over. */
export function CreateStoreModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const idPrefix = useId();
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [created, setCreated] = useState<CreatedStore | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setIsSubmitting(true);
    try {
      const res = await fetch(`${BASE_PATH}/api/super-admin/stores`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (!res.ok) {
        setError(await errorText(res));
        return;
      }
      const d = (await res.json()) as { store: { name: string }; login: Login };
      setCreated({ name: d.store.name, login: d.login });
      onCreated();
    } catch {
      setError("Server bilan aloqa yo'q. Do'kon qo'shilmadi, qayta urinib ko'ring.");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (created) {
    return (
      <Modal title="Do'kon qo'shildi" icon={StoreIcon} onClose={onClose}>
        <CreatedLogin created={created} />
        <button type="button" onClick={onClose} className="btn-primary w-full">Tayyor</button>
      </Modal>
    );
  }

  return (
    <Modal title="Yangi do'kon qo'shish" icon={StoreIcon} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {FIELDS.map((f) => {
          const id = `${idPrefix}-${f.key}`;
          const hintId = f.hint ? `${id}-hint` : undefined;
          return (
            <div key={f.key}>
              <label htmlFor={id} className="field-label">{f.label}</label>
              <input
                id={id}
                type={f.type ?? "text"}
                inputMode={f.inputMode}
                autoComplete={f.autoComplete}
                min={f.type === "number" ? 0 : undefined}
                step={f.type === "number" ? 1 : undefined}
                required={f.required}
                aria-describedby={hintId}
                className="input-field"
                value={form[f.key]}
                onChange={(e) => setForm((p) => ({ ...p, [f.key]: e.target.value }))}
              />
              {f.hint && <p id={hintId} className="mt-1 text-xs text-muted">{f.hint}</p>}
            </div>
          );
        })}
        {error && <p role="alert" className="text-sm font-medium text-bad">{error}</p>}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} className="btn-secondary">Bekor qilish</button>
          <button type="submit" disabled={isSubmitting} aria-busy={isSubmitting} className="btn-primary">
            {isSubmitting && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
            Do&apos;konni qo&apos;shish
          </button>
        </div>
      </form>
    </Modal>
  );
}

function CreatedLogin({ created }: { created: CreatedStore }) {
  const [isCopied, setIsCopied] = useState(false);
  const text = `Panel: ${window.location.origin}${BASE_PATH}/dashboard\nLogin: ${created.login.email}\nParol: ${created.login.password}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setIsCopied(true);
    } catch {
      setIsCopied(false);
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-sm leading-5 text-muted">
        <span className="font-semibold text-ink">{created.name}</span> qo&apos;shildi va tasdiqlandi. Bu loginni do&apos;kon egasiga bering.
        Parol faqat hozir ko&apos;rinadi, keyin uni qayta ko&apos;rib bo&apos;lmaydi.
      </p>
      <pre className="whitespace-pre-wrap break-all rounded-2xl bg-surface-2 p-4 font-mono text-sm text-ink">{text}</pre>
      <button type="button" onClick={() => void copy()} className="btn-secondary w-full">
        {isCopied ? <Check aria-hidden className="h-4 w-4" /> : <Copy aria-hidden className="h-4 w-4" />}
        {isCopied ? "Nusxa olindi" : "Nusxa olish"}
      </button>
    </div>
  );
}
