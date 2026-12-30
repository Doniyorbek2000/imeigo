"use client";

import { useRef, useState } from "react";
import { Loader2, Plus, Smartphone, Trash2 } from "lucide-react";
import { Modal } from "@/components/ui";
import { normalizeImei } from "@/lib/imei";
import { ImeiScanner } from "./ImeiScanner";
import { postShop } from "./post";

interface Row {
  imei: string;
  imei2: string;
  model: string;
  /** Null until the server answered. */
  check: { isChecked: boolean; isInStock: boolean; flag: string | null } | null;
  error: string;
}

/** As many as one request takes; a bigger delivery goes in parts. */
const MAX_ROWS = 100;
const MAX_SUM = 1_000_000_000;
const FLAGS: Record<string, string> = {
  STOLEN: "O'g'irlangan deb e'lon qilingan",
  LOST: "Yo'qolgan deb e'lon qilingan",
  MDM_LOCKED: "Nasiya uchun bloklangan",
  INSTALLMENT: "Nasiyada turibdi",
};

/** Takes a delivery of phones into the stock: scan one after another (camera or a scanner gun), one price for all. */
export function PhonesDialog({ branchId, onClose, onAdded }: { branchId: string; onClose: () => void; onAdded: (count: number, isDone: boolean) => void }) {
  const [rows, setRows] = useState<Row[]>([]);
  const rowsRef = useRef<Row[]>([]);
  const [typed, setTyped] = useState("");
  const [typedError, setTypedError] = useState("");
  const [shared, setShared] = useState({ cost: "", price: "", supplier: "" });
  const [error, setError] = useState("");
  const [isBusy, setIsBusy] = useState(false);

  // The ref is the source of truth: the scanner may add two phones before React renders once.
  const update = (change: (rows: Row[]) => Row[]) => {
    rowsRef.current = change(rowsRef.current);
    setRows(rowsRef.current);
  };
  const patch = (imei: string, change: (row: Row) => Partial<Row>) => update((all) => all.map((r) => (r.imei === imei ? { ...r, ...change(r) } : r)));

  async function check(imei: string, imei2: string) {
    const info = await postShop({ action: "check-imeis", imeis: imei2 ? [imei, imei2] : [imei] });
    if (info.error) return patch(imei, () => ({ check: { isChecked: false, isInStock: false, flag: null } }));
    patch(imei, (r) => ({ model: r.model || String(info.model), check: { isChecked: Boolean(info.isChecked), isInStock: Boolean(info.isInStock), flag: info.flag as string | null } }));
  }

  /** Returns what the scanner shows. */
  function add([imei, imei2 = ""]: string[]): string {
    if (rowsRef.current.some((r) => [r.imei, r.imei2].some((v) => v && (v === imei || v === imei2)))) return "Bu telefon ro'yxatda bor";
    if (rowsRef.current.length >= MAX_ROWS) return `Bir martada ${MAX_ROWS} ta. Avval shularni omborga qo'shing.`;
    update((all) => [{ imei, imei2, model: "", check: null, error: "" }, ...all]);
    void check(imei, imei2);
    return `Ro'yxatga qo'shildi: ${rowsRef.current.length} ta`;
  }

  function addTyped() {
    const imei = normalizeImei(typed);
    if (!imei) return setTypedError("IMEI noto'g'ri. 15 ta raqamni tekshiring.");
    const size = rowsRef.current.length;
    const text = add([imei]);
    setTypedError(rowsRef.current.length > size ? "" : text);
    setTyped("");
  }

  function close() {
    if (rows.length === 0 || confirm(`${rows.length} ta telefon hali omborga qo'shilmadi. Yopilsinmi?`)) onClose();
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setIsBusy(true);
    setError("");
    const result = await postShop({
      action: "add-phones", branchId, cost: Number(shared.cost), price: Number(shared.price), supplier: shared.supplier,
      phones: rows.map(({ imei, imei2, model }) => ({ imei, imei2, model })),
    });
    setIsBusy(false);
    if (result.error) return setError(result.error);
    const failed = result.failed as { imei: string; error: string }[];
    onAdded(Number(result.added), failed.length === 0);
    update((all) => all.flatMap((r) => failed.filter((f) => f.imei === r.imei).map((f) => ({ ...r, error: f.error }))));
    if (failed.length > 0) setError(`${String(result.added)} ta qo'shildi. Quyidagi ${failed.length} tasi qo'shilmadi.`);
  }

  return (
    <Modal title="Telefon kiritish" icon={Smartphone} onClose={close} size="max-w-lg">
      <form onSubmit={save} className="space-y-4">
        <ImeiScanner label="IMEI skanerlash" className="btn-primary w-full" isBatch onDetected={add} />
        <div>
          <label htmlFor="phones-imei" className="field-label">Yoki IMEI (qo&apos;lda, skaner apparatda)</label>
          <div className="flex gap-2">
            <input
              id="phones-imei" className="input-field min-w-0 flex-1 font-mono" inputMode="numeric" autoComplete="off" maxLength={40} value={typed}
              aria-invalid={Boolean(typedError)} aria-describedby="phones-imei-error" onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return; // a scanner gun ends with Enter: take the IMEI, do not send the form
                e.preventDefault();
                addTyped();
              }}
            />
            <button type="button" onClick={addTyped} aria-label="IMEI'ni ro'yxatga qo'shish" className="btn-secondary"><Plus aria-hidden className="h-4 w-4" /></button>
          </div>
          <p id="phones-imei-error" role="alert" className="mt-1 text-sm font-medium text-bad empty:hidden">{typedError}</p>
        </div>

        {rows.length > 0 && (
          <ul aria-label={`Kiritilayotgan telefonlar: ${rows.length} ta`} className="max-h-72 divide-y divide-line overflow-y-auto rounded-2xl border border-line">
            {rows.map((r) => (
              <li key={r.imei} className="space-y-2 p-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 break-all font-mono text-xs text-muted">{r.imei}{r.imei2 && <span className="block">{r.imei2}</span>}</p>
                  <button type="button" onClick={() => update((all) => all.filter((x) => x.imei !== r.imei))} aria-label={`${r.imei}: ro'yxatdan olish`} className="icon-btn -my-2"><Trash2 aria-hidden className="h-4 w-4 text-bad" /></button>
                </div>
                <input className="input-field" aria-label={`${r.imei}: telefon nomi`} placeholder="Telefon nomi" required maxLength={200} value={r.model} onChange={(e) => patch(r.imei, () => ({ model: e.target.value }))} />
                {r.check?.flag && <p role="alert" className="badge-locked">{FLAGS[r.check.flag] ?? r.check.flag}</p>}
                {(r.error || r.check?.isInStock) && <p className="text-sm font-medium text-bad">{r.error || "Bu IMEI omborda bor"}</p>}
                {r.check && !r.check.isChecked && <p className="text-xs text-muted">IMEGO bazasida tekshirib bo&apos;lmadi</p>}
              </li>
            ))}
          </ul>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          {([["cost", "Tannarxi, bir dona (so'm)", 0], ["price", "Sotish narxi, bir dona (so'm)", 1]] as const).map(([key, label, min]) => (
            <div key={key}>
              <label htmlFor={`phones-${key}`} className="field-label">{label}</label>
              <input id={`phones-${key}`} type="number" inputMode="numeric" step={1} min={min} max={MAX_SUM} required className="input-field" value={shared[key]} onChange={(e) => setShared((s) => ({ ...s, [key]: e.target.value }))} />
            </div>
          ))}
        </div>
        <div>
          <label htmlFor="phones-supplier" className="field-label">Ta&apos;minotchi (ixtiyoriy)</label>
          <input id="phones-supplier" className="input-field" maxLength={200} autoComplete="off" value={shared.supplier} onChange={(e) => setShared((s) => ({ ...s, supplier: e.target.value }))} />
        </div>
        {error && <p role="alert" className="text-sm font-medium text-bad">{error}</p>}
        <button type="submit" disabled={isBusy || rows.length === 0} aria-busy={isBusy} className="btn-primary w-full">
          {isBusy && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
          {rows.length > 0 ? `${rows.length} ta telefonni omborga qo'shish` : "Avval IMEI kiriting"}
        </button>
      </form>
    </Modal>
  );
}
