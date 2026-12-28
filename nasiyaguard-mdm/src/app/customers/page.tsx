"use client";

import { useCallback, useEffect, useState } from "react";
import { Copy, Inbox, NotebookPen, Phone, Plus, Users } from "lucide-react";
import { errorText, FullScreenLoader, logout, NoticeBar, type Notice } from "@/components/ui";
import { PanelSection, PanelShell, SectionMessage, TBODY, TD, TH, THEAD_ROW } from "@/components/PanelShell";
import { InstagramPanel } from "@/components/InstagramPanel";
import { StoreAuthCard } from "@/components/StoreAuthCard";
import { formatMoney, telHref, timeAgo } from "@/components/dashboard/model";
import { FormDialog } from "@/components/shop/FormDialog";
import { BASE_PATH } from "@/lib/base-path";
import type { CustomerRow, LeadRow, LeadStage } from "@/lib/leads";

interface Data {
  leads: LeadRow[];
  customers: CustomerRow[];
  storeId: string;
  storeName: string;
  role: string;
  email: string;
}

const OFFLINE = "Server bilan aloqa yo'q. Qayta urinib ko'ring.";
const STAGES: Record<LeadStage, string> = { NEW: "Yangi", CONTACTED: "Bog'lanildi", COMING: "Keladi", WON: "Sotib oldi", LOST: "Rad etdi" };
const SOURCES: [string, string][] = [["INSTAGRAM", "Instagram"], ["TELEGRAM", "Telegram"], ["CALL", "Qo'ng'iroq"], ["VISIT", "Do'konga keldi"], ["OTHER", "Boshqa"]];
const SOURCE: Record<string, string> = { ...Object.fromEntries(SOURCES), FORM: "Ariza havolasi" };
const SEGMENTS: Record<CustomerRow["segment"], { label: string; cls: string }> = {
  ACTIVE: { label: "To'layapti", cls: "badge-paid" }, GOOD: { label: "To'liq to'lagan", cls: "badge-active" }, LATE: { label: "Kechikkan", cls: "badge-locked" },
};

function Tabs<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string, number][]; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2 p-4">
      {options.map(([key, text, count]) => (
        <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)} className={`${value === key ? "btn-primary" : "btn-secondary"} px-3 text-xs`}>{text}: {count}</button>
      ))}
    </div>
  );
}

export default function CustomersPage() {
  const [data, setData] = useState<Data | null>(null);
  const [status, setStatus] = useState<"loading" | "signed-out" | "ready">("loading");
  const [notice, setNotice] = useState<Notice>(null);
  const [stage, setStage] = useState<LeadStage>("NEW");
  const [segment, setSegment] = useState<CustomerRow["segment"]>("GOOD");
  /** Open "write a lead" form with the name to start from; null = closed. */
  const [newLead, setNewLead] = useState<{ name: string; source: string } | null>(null);
  const [editing, setEditing] = useState<LeadRow | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`${BASE_PATH}/api/leads`);
      if (res.status === 401) return setStatus("signed-out");
      if (res.ok) setData((await res.json()) as Data);
      else setNotice({ tone: "error", text: await errorText(res) });
    } catch {
      setNotice({ tone: "error", text: OFFLINE });
    }
    setStatus("ready");
  }, []);
  useEffect(() => void load(), [load]);

  async function send(body: object): Promise<string | null> {
    try {
      const res = await fetch(`${BASE_PATH}/api/leads`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!res.ok) return await errorText(res);
      await load();
      return null;
    } catch {
      return OFFLINE;
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${BASE_PATH}/lead/${data!.storeId}`);
      setNotice({ tone: "ok", text: "Havola nusxalandi. Uni Instagram yoki Telegram sahifangizga qo'ying." });
    } catch {
      setNotice({ tone: "error", text: "Nusxalab bo'lmadi. Havolani qo'lda belgilab oling." });
    }
  }

  if (status === "loading") return <FullScreenLoader />;
  if (status === "signed-out") return <StoreAuthCard onLoggedIn={() => void load()} />;

  const leads = data?.leads.filter((l) => l.stage === stage) ?? [];
  const customers = data?.customers.filter((c) => c.segment === segment) ?? [];

  return (
    <PanelShell
      caption="Mijozlar" title="Mijozlar" subtitle={data?.storeName ?? ""} email={data?.email ?? ""} role={data?.role} nav={[]}
      onLogout={() => void logout().then(() => setStatus("signed-out"))}
      actions={data && <button type="button" onClick={() => setNewLead({ name: "", source: SOURCES[0][0] })} className="btn-primary"><Plus aria-hidden className="h-4 w-4" />Murojaat yozish</button>}
    >
      <NoticeBar notice={notice} onClose={() => setNotice(null)} />
      {data && (
        <>
          <InstagramPanel onNotice={setNotice} onLead={(name) => setNewLead({ name, source: "INSTAGRAM" })} />

          <PanelSection id="leads" title="Murojaatlar" icon={Inbox}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4 text-sm">
              <p className="min-w-0 leading-5 text-muted">Ariza havolasi: <span className="break-all font-mono text-xs text-ink">{`${window.location.origin}${BASE_PATH}/lead/${data.storeId}`}</span></p>
              <button type="button" onClick={() => void copyLink()} className="btn-secondary px-3 text-xs"><Copy aria-hidden className="h-4 w-4" />Nusxalash</button>
            </div>
            <Tabs label="Bosqich" value={stage} onChange={setStage} options={(Object.keys(STAGES) as LeadStage[]).map((s) => [s, STAGES[s], data.leads.filter((l) => l.stage === s).length])} />
            {leads.length === 0 ? <SectionMessage>Bu bosqichda murojaat yo&apos;q.</SectionMessage> : (
              <ul className="divide-y divide-line">
                {leads.map((l) => (
                  <li key={l.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-3 text-sm">
                    <div className="min-w-0 flex-1 basis-60">
                      <p className="font-semibold text-ink">{l.name}</p>
                      <a href={telHref(l.phone)} className="inline-flex min-h-6 items-center gap-1 text-accent-ink hover:underline"><Phone aria-hidden className="h-3.5 w-3.5" />{l.phone}</a>
                      {l.note && <p className="whitespace-pre-line break-words text-ink">{l.note}</p>}
                      <p className="text-xs text-muted">{SOURCE[l.source]}, {timeAgo(l.createdAt)}{l.author && `, ${l.author}`}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <select aria-label={`${l.name}: bosqich`} className="input-field w-auto" value={l.stage}
                        onChange={(e) => void send({ action: "update", id: l.id, stage: e.target.value }).then((failed) => failed && setNotice({ tone: "error", text: failed }))}>
                        {Object.entries(STAGES).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
                      </select>
                      <button type="button" onClick={() => setEditing(l)} className="btn-secondary px-3" aria-label={`${l.name}: izoh`}><NotebookPen aria-hidden className="h-4 w-4" /></button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </PanelSection>

          <PanelSection id="segments" title="Nasiya mijozlari" icon={Users}>
            <Tabs label="Guruh" value={segment} onChange={setSegment} options={(Object.keys(SEGMENTS) as CustomerRow["segment"][]).map((s) => [s, SEGMENTS[s].label, data.customers.filter((c) => c.segment === s).length])} />
            {customers.length === 0 ? <SectionMessage>Bu guruhda mijoz yo&apos;q.</SectionMessage> : (
              <table className="stack-table w-full text-sm">
                <thead><tr className={THEAD_ROW}>{["Mijoz", "Olgan telefonlari", "Jami xaridi", "Holati"].map((h) => <th key={h} className={TH}>{h}</th>)}</tr></thead>
                <tbody className={TBODY}>
                  {customers.map((c) => (
                    <tr key={c.phone}>
                      <td className={TD} data-full><p className="font-semibold text-ink">{c.name}</p><a href={telHref(c.phone)} className="text-accent-ink hover:underline">{c.phone}</a></td>
                      <td className={TD} data-label="Telefonlari">{c.models.join(", ")}</td>
                      <td className={`${TD} whitespace-nowrap font-mono`} data-label="Jami xaridi">{formatMoney(c.total)}</td>
                      <td className={TD} data-label="Holati"><span className={SEGMENTS[c.segment].cls}>{SEGMENTS[c.segment].label}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </PanelSection>
        </>
      )}
      {newLead && (
        <FormDialog title="Murojaat yozish" icon={Inbox} submit="Saqlash" onClose={() => setNewLead(null)}
          fields={[{ key: "name", label: "Ismi", initial: newLead.name }, { key: "phone", label: "Telefoni", kind: "tel" }, { key: "source", label: "Qayerdan", options: SOURCES, initial: newLead.source }, { key: "note", label: "Nima so'radi", optional: true }]}
          onSubmit={async (v) => {
            const failed = await send({ action: "add", ...v });
            if (!failed) setNewLead(null);
            return failed;
          }} />
      )}
      {editing && (
        <FormDialog title={editing.name} icon={NotebookPen} submit="Saqlash" onClose={() => setEditing(null)}
          fields={[{ key: "note", label: "Izoh", optional: true, initial: editing.note }]}
          onSubmit={async (v) => {
            const failed = await send({ action: "update", id: editing.id, ...v });
            if (!failed) setEditing(null);
            return failed;
          }} />
      )}
    </PanelShell>
  );
}
