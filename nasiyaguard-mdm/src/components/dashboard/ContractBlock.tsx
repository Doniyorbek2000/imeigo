"use client";

import { useEffect, useState } from "react";
import { FileText, Loader2, Printer } from "lucide-react";
import { errorText } from "@/components/ui";
import { BASE_PATH } from "@/lib/base-path";
import type { Device } from "./model";

interface Contract {
  number: string;
  buyerSignedAt: string | null;
  guarantorName: string | null;
  guarantorSignedAt: string | null;
}

const OFFLINE = "Server bilan aloqa yo'q. Qayta urinib ko'ring.";

function Signature({ who, at }: { who: string; at: string | null }) {
  return (
    <li className="flex flex-wrap items-center gap-2">
      <span className={at ? "badge-active" : "badge-warning"}>{at ? "Imzoladi" : "Imzo kutilmoqda"}</span>
      {who}
      {at && <time className="text-xs text-muted">{new Date(at).toLocaleString("ru-RU", { timeZone: "Asia/Tashkent" })}</time>}
    </li>
  );
}

/** Contract of one sale: write it, see who signed, print it. */
export function ContractBlock({ device }: { device: Device }) {
  const [contract, setContract] = useState<Contract | null | undefined>(undefined);
  const [form, setForm] = useState({ downPayment: device.downPayment ? String(device.downPayment) : "", guarantorName: "", guarantorPhone: "" });
  const [isEditing, setIsEditing] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState("");
  const url = `${BASE_PATH}/api/device/${encodeURIComponent(device.id)}/contract`;

  useEffect(() => {
    let isCurrent = true;
    fetch(url)
      .then(async (res) => {
        if (!res.ok) throw new Error(await errorText(res));
        const json = (await res.json()) as { contract: Contract | null };
        if (isCurrent) setContract(json.contract);
      })
      .catch((err: unknown) => isCurrent && setError(err instanceof TypeError ? OFFLINE : (err as Error).message));
    return () => {
      isCurrent = false;
    };
  }, [url]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setIsBusy(true);
    setError("");
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, downPayment: Number(form.downPayment || 0) }),
      });
      if (!res.ok) return setError(await errorText(res));
      setContract(((await res.json()) as { contract: Contract }).contract);
      setIsEditing(false);
    } catch {
      setError(OFFLINE);
    } finally {
      setIsBusy(false);
    }
  }

  const isSigned = Boolean(contract?.buyerSignedAt || contract?.guarantorSignedAt);
  const field = (key: keyof typeof form, label: string, props: React.InputHTMLAttributes<HTMLInputElement>) => (
    <div>
      <label htmlFor={`contract-${key}`} className="field-label">{label}</label>
      <input id={`contract-${key}`} className="input-field" value={form[key]} onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))} {...props} />
    </div>
  );

  return (
    <div>
      <h3 className="mb-2 text-base font-semibold text-ink">Shartnoma</h3>
      {contract === undefined && !error && (
        <p className="flex items-center gap-2 text-xs text-muted"><Loader2 aria-hidden className="h-3.5 w-3.5 animate-spin" /> Yuklanmoqda...</p>
      )}
      {contract && !isEditing && (
        <div className="space-y-3 rounded-2xl border border-line p-4 text-sm text-ink">
          <p className="font-semibold">№ {contract.number}</p>
          <ul className="space-y-1.5">
            <Signature who={`Xaridor: ${device.customerName}`} at={contract.buyerSignedAt} />
            {contract.guarantorName && <Signature who={`Kafil: ${contract.guarantorName}`} at={contract.guarantorSignedAt} />}
          </ul>
          {!isSigned && (
            <p className="text-xs leading-5 text-muted">
              Mijoz IMEGO ilovasida &quot;Mening telefonlarim&quot; bo&apos;limida SMS kod bilan imzolaydi. Yoki chop etib, qog&apos;ozda imzolating.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <a href={`${BASE_PATH}/contract/${encodeURIComponent(device.id)}`} target="_blank" rel="noopener" className="btn-secondary px-3 text-xs">
              <Printer aria-hidden className="h-4 w-4" />
              Ochish va chop etish
            </a>
            {!isSigned && (
              <button type="button" onClick={() => setIsEditing(true)} className="btn-secondary px-3 text-xs">Qayta tuzish</button>
            )}
          </div>
        </div>
      )}
      {(contract === null || isEditing) && (
        <form onSubmit={save} className="space-y-3 rounded-2xl border border-line p-4">
          <div className="grid gap-3 sm:grid-cols-3">
            {field("downPayment", "Boshlang'ich to'lov (so'm)", { inputMode: "numeric", pattern: "\\d*", title: "Faqat raqam", placeholder: "0" })}
            {field("guarantorName", "Kafil ismi (ixtiyoriy)", { autoComplete: "off", required: Boolean(form.guarantorPhone) })}
            {field("guarantorPhone", "Kafil telefoni", { type: "tel", autoComplete: "off", placeholder: "+998 90 123 45 67", required: Boolean(form.guarantorName) })}
          </div>
          <button type="submit" disabled={isBusy} aria-busy={isBusy} className="btn-primary">
            {isBusy ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <FileText aria-hidden className="h-4 w-4" />}
            Shartnoma tuzish
          </button>
        </form>
      )}
      {error && <p role="alert" className="mt-2 text-sm font-medium text-bad">{error}</p>}
    </div>
  );
}
