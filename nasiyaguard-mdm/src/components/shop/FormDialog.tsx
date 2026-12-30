"use client";

import { useState } from "react";
import { Loader2, type LucideIcon } from "lucide-react";
import { Modal } from "@/components/ui";

export interface Field {
  key: string;
  label: string;
  /** "money" and "count" send whole numbers. */
  kind?: "text" | "money" | "count" | "tel" | "code" | "date" | "time";
  options?: [value: string, label: string][];
  initial?: string;
  optional?: boolean;
  min?: number;
  max?: number;
  /** For numbers with a fraction. */
  step?: number;
  isHidden?: (values: Record<string, string>) => boolean;
}

const isNumber = (f: Field) => f.kind === "money" || f.kind === "count";

/** One dialog for the shop's short forms. `onSubmit` returns an error to show, or null when done. */
export function FormDialog({ title, icon, submit, fields, hint, onSubmit, onClose }: {
  title: string;
  icon: LucideIcon;
  submit: string;
  fields: Field[];
  hint?: (values: Record<string, string>) => React.ReactNode;
  onSubmit: (values: Record<string, string | number>) => Promise<string | null>;
  onClose: () => void;
}) {
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(fields.map((f) => [f.key, f.initial ?? f.options?.[0]?.[0] ?? ""])));
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState("");
  const shown = fields.filter((f) => !f.isHidden?.(values));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setIsBusy(true);
    setError("");
    const failed = await onSubmit(Object.fromEntries(shown.map((f) => [f.key, isNumber(f) ? Number(values[f.key]) : values[f.key]])));
    setIsBusy(false);
    if (failed) setError(failed);
  }

  return (
    <Modal title={title} icon={icon} onClose={onClose} size="max-w-md">
      <form onSubmit={save} className="space-y-4">
        {shown.map((f) => {
          const common = {
            id: `form-${f.key}`, value: values[f.key], required: !f.optional, className: "input-field",
            onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setValues((v) => ({ ...v, [f.key]: e.target.value })),
          };
          return (
            <div key={f.key}>
              <label htmlFor={common.id} className="field-label">{f.label}{f.optional && " (ixtiyoriy)"}</label>
              {f.options ? (
                // "" is a real choice (the main shop), so a select is never "required".
                <select {...common} required={false}>{f.options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
              ) : isNumber(f) ? (
                <input {...common} type="number" inputMode="numeric" step={f.step ?? 1} min={f.min ?? 0} max={f.max ?? 1_000_000_000} />
              ) : f.kind === "code" ? (
                <input {...common} inputMode="numeric" pattern="\d{4}" maxLength={4} autoComplete="off" title="4 ta raqam" />
              ) : (
                <input {...common} type={f.kind === "tel" || f.kind === "date" || f.kind === "time" ? f.kind : "text"} maxLength={200} autoComplete="off" />
              )}
            </div>
          );
        })}
        {hint?.(values)}
        {error && <p role="alert" className="text-sm font-medium text-bad">{error}</p>}
        <button type="submit" disabled={isBusy} aria-busy={isBusy} className="btn-primary w-full">
          {isBusy && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
          {submit}
        </button>
      </form>
    </Modal>
  );
}
