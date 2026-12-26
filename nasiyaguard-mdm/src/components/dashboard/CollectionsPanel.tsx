"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, NotebookPen, Phone } from "lucide-react";
import { errorText, Modal } from "@/components/ui";
import { SectionMessage, TBODY, TD, TH, THEAD_ROW } from "@/components/PanelShell";
import { BASE_PATH } from "@/lib/base-path";
import type { CollectionRow, PromiseState } from "@/lib/collections";
import { tashkentDay } from "@/lib/payment-due";
import { formatMoney, telHref, timeAgo } from "./model";

const BUCKETS = [
  { label: "Hammasi", min: 0, max: Infinity },
  { label: "1–30 kun", min: 1, max: 30 },
  { label: "31–60 kun", min: 31, max: 60 },
  { label: "61–90 kun", min: 61, max: 90 },
  { label: "90+ kun", min: 91, max: Infinity },
];
const KINDS = { CALL: "Qo'ng'iroq", VISIT: "Uyiga borildi", PROMISE: "To'lov va'dasi", NOTE: "Izoh" };
const PROMISE: Record<PromiseState, { label: string; cls: string }> = {
  WAITING: { label: "kutilmoqda", cls: "badge-warning" },
  KEPT: { label: "bajarildi", cls: "badge-active" },
  BROKEN: { label: "bajarilmadi", cls: "badge-locked" },
};
const OFFLINE = "Server bilan aloqa yo'q. Qayta urinib ko'ring.";
const day = (iso: string) => new Date(iso).toLocaleDateString("ru-RU", { timeZone: "Asia/Tashkent" });

/** Late payers by days late, the last thing done about each, and their promises. `version` changes when the dashboard reloads. */
export function CollectionsPanel({ version }: { version: unknown }) {
  const [rows, setRows] = useState<CollectionRow[] | null>(null);
  const [error, setError] = useState("");
  const [bucket, setBucket] = useState(0);
  const [target, setTarget] = useState<CollectionRow | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`${BASE_PATH}/api/dashboard/collections`);
      if (!res.ok) return setError(await errorText(res));
      setRows(((await res.json()) as { rows: CollectionRow[] }).rows);
      setError("");
    } catch {
      setError(OFFLINE);
    }
  }, []);
  useEffect(() => void load(), [load, version]);

  if (error) return <p role="alert" className="p-5 text-sm font-medium text-bad">{error}</p>;
  if (!rows) return <SectionMessage isLoading>Yuklanmoqda...</SectionMessage>;
  if (rows.length === 0) return <SectionMessage>Muddati o&apos;tgan to&apos;lov yo&apos;q.</SectionMessage>;

  const inBucket = (i: number) => rows.filter((r) => r.daysLate >= BUCKETS[i].min && r.daysLate <= BUCKETS[i].max);
  const shown = inBucket(bucket);
  return (
    <>
      <div role="group" aria-label="Kechikish kunlari" className="flex flex-wrap gap-2 p-4">
        {BUCKETS.map((b, i) => (
          <button key={b.label} type="button" aria-pressed={bucket === i} onClick={() => setBucket(i)} className={`${bucket === i ? "btn-primary" : "btn-secondary"} px-3 text-xs`}>
            {b.label}: {inBucket(i).length}
          </button>
        ))}
      </div>
      <p className="px-4 pb-3 text-sm text-muted">
        Muddati o&apos;tgan summa: <span className="font-mono font-semibold text-ink">{formatMoney(shown.reduce((sum, r) => sum + r.overdue, 0))}</span>
      </p>
      <table className="stack-table w-full text-sm">
        <thead>
          <tr className={THEAD_ROW}>
            {["Mijoz", "Kechikish", "Summa", "Oxirgi amal", "Va'da", ""].map((h) => <th key={h} className={TH}>{h}</th>)}
          </tr>
        </thead>
        <tbody className={TBODY}>
          {shown.map((r) => (
            <tr key={r.deviceId}>
              <td className={TD} data-full>
                <p className="font-semibold text-ink">{r.customerName}</p>
                <a href={telHref(r.customerPhone)} className="inline-flex min-h-6 items-center gap-1 text-accent-ink hover:underline">
                  <Phone aria-hidden className="h-3.5 w-3.5" />{r.customerPhone}
                </a>
                <p className="text-xs text-muted">{r.model}{r.status === "LOCKED" && ", bloklangan"}</p>
              </td>
              <td className={TD} data-label="Kechikish">{r.daysLate > 0 ? `${r.daysLate} kun` : "—"}</td>
              <td className={`${TD} whitespace-nowrap font-mono font-semibold`} data-label="Summa">{formatMoney(r.overdue)}</td>
              <td className={TD} data-label="Oxirgi amal">
                {r.lastNote ? (
                  <>
                    <p>{KINDS[r.lastNote.kind]}, {timeAgo(r.lastNote.createdAt)}</p>
                    {r.lastNote.text && <p className="max-w-xs break-words text-xs text-muted">{r.lastNote.text}</p>}
                  </>
                ) : "—"}
              </td>
              <td className={TD} data-label="Va'da">
                {r.promise ? <span className={PROMISE[r.promise.state].cls}>{day(r.promise.date)}, {PROMISE[r.promise.state].label}</span> : "—"}
              </td>
              <td className={TD} data-full>
                <button type="button" onClick={() => setTarget(r)} className="btn-secondary px-3 text-xs" aria-label={`${r.customerName}: amal yozish`}>
                  <NotebookPen aria-hidden className="h-4 w-4" />
                  Yozish
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {shown.length === 0 && <SectionMessage>Bu guruhda mijoz yo&apos;q.</SectionMessage>}
      {target && <NoteDialog row={target} onClose={() => setTarget(null)} onSaved={() => { setTarget(null); void load(); }} />}
    </>
  );
}

function NoteDialog({ row, onClose, onSaved }: { row: CollectionRow; onClose: () => void; onSaved: () => void }) {
  const [kind, setKind] = useState<keyof typeof KINDS>("CALL");
  const [text, setText] = useState("");
  const [promiseDate, setPromiseDate] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setIsBusy(true);
    setError("");
    try {
      const res = await fetch(`${BASE_PATH}/api/device/${encodeURIComponent(row.deviceId)}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, text, promiseDate }),
      });
      if (!res.ok) return setError(await errorText(res));
      onSaved();
    } catch {
      setError(OFFLINE);
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <Modal title={row.customerName} icon={NotebookPen} onClose={onClose} size="max-w-md">
      <form onSubmit={save} className="space-y-4">
        <div>
          <label htmlFor="note-kind" className="field-label">Nima qilindi</label>
          <select id="note-kind" className="input-field" value={kind} onChange={(e) => setKind(e.target.value as keyof typeof KINDS)}>
            {Object.entries(KINDS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
        {kind === "PROMISE" && (
          <div>
            <label htmlFor="note-date" className="field-label">Qachon to&apos;laydi</label>
            <input id="note-date" type="date" required className="input-field" min={tashkentDay(Date.now())} value={promiseDate} onChange={(e) => setPromiseDate(e.target.value)} />
            <p className="mt-1 text-xs text-muted">O&apos;sha kuni ertalab Telegram&apos;ga eslatma keladi.</p>
          </div>
        )}
        <div>
          <label htmlFor="note-text" className="field-label">Izoh{kind === "PROMISE" && " (ixtiyoriy)"}</label>
          <textarea id="note-text" rows={3} maxLength={500} required={kind !== "PROMISE"} className="input-field resize-y" value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        {error && <p role="alert" className="text-sm font-medium text-bad">{error}</p>}
        <button type="submit" disabled={isBusy} aria-busy={isBusy} className="btn-primary w-full">
          {isBusy && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
          Saqlash
        </button>
      </form>
    </Modal>
  );
}
