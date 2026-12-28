"use client";

import { useCallback, useEffect, useState } from "react";
import { Banknote, FileSpreadsheet, Plus, Scale, ShoppingCart, Smartphone, Trash2, TrendingUp, Users, Wallet } from "lucide-react";
import { errorText, FullScreenLoader, logout, NoticeBar, type Notice } from "@/components/ui";
import { PanelSection, PanelShell, SectionMessage, TBODY, TD, TH, THEAD_ROW } from "@/components/PanelShell";
import { StoreAuthCard } from "@/components/StoreAuthCard";
import { formatMoney } from "@/components/dashboard/model";
import { FormDialog } from "@/components/shop/FormDialog";
import { BASE_PATH } from "@/lib/base-path";
import { EXPENSE_CATEGORIES } from "@/lib/expense-categories";
import type { MonthReport } from "@/lib/finance";
import { tashkentDay } from "@/lib/payment-due";

type Report = MonthReport & { month: string; email: string; storeName: string };

const OFFLINE = "Server bilan aloqa yo'q. Qayta urinib ko'ring.";

function Line({ label, sum, isTotal = false }: { label: string; sum: number; isTotal?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-4 py-2 ${isTotal ? "font-bold text-ink" : "text-muted"}`}>
      <dt>{label}</dt>
      <dd className={`whitespace-nowrap font-mono ${sum < 0 && isTotal ? "text-bad" : "text-ink"}`}>{sum < 0 ? "−" : ""}{formatMoney(Math.abs(sum))}</dd>
    </div>
  );
}

function Groups({ rows, head }: { rows: MonthReport["sellers"]; head: string }) {
  return (
    <table className="stack-table w-full text-sm">
      <thead><tr className={THEAD_ROW}>{[head, "Sotuv", "Tushum", "Yalpi foyda"].map((h) => <th key={h} className={TH}>{h}</th>)}</tr></thead>
      <tbody className={TBODY}>
        {rows.map((r) => (
          <tr key={r.name}>
            <td className={`${TD} font-semibold text-ink`} data-full>{r.name}</td>
            <td className={TD} data-label="Sotuv">{r.count} ta</td>
            <td className={`${TD} whitespace-nowrap font-mono`} data-label="Tushum">{formatMoney(r.revenue)}</td>
            <td className={`${TD} whitespace-nowrap font-mono`} data-label="Yalpi foyda">{formatMoney(r.profit)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function FinancePage() {
  const [report, setReport] = useState<Report | null>(null);
  const [status, setStatus] = useState<"loading" | "signed-out" | "ready">("loading");
  const [month, setMonth] = useState(() => tashkentDay(Date.now()).slice(0, 7));
  const [notice, setNotice] = useState<Notice>(null);
  const [isAdding, setIsAdding] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`${BASE_PATH}/api/finance?month=${month}`);
      if (res.status === 401) return setStatus("signed-out");
      if (res.ok) setReport((await res.json()) as Report);
      else setNotice({ tone: "error", text: await errorText(res) });
    } catch {
      setNotice({ tone: "error", text: OFFLINE });
    }
    setStatus("ready");
  }, [month]);
  useEffect(() => void load(), [load]);

  async function send(body: object): Promise<string | null> {
    try {
      const res = await fetch(`${BASE_PATH}/api/finance`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!res.ok) return await errorText(res);
      await load();
      return null;
    } catch {
      return OFFLINE;
    }
  }

  async function remove(id: string, label: string) {
    if (!confirm(`${label} xarajati o'chirilsinmi?`)) return;
    const failed = await send({ action: "remove", id });
    setNotice(failed ? { tone: "error", text: failed } : { tone: "ok", text: "Xarajat o'chirildi." });
  }

  if (status === "loading") return <FullScreenLoader />;
  if (status === "signed-out") return <StoreAuthCard onLoggedIn={() => void load()} />;

  return (
    <PanelShell
      caption="Moliya" title="Moliya" subtitle={report?.storeName ?? ""} email={report?.email ?? ""}
      nav={[
        { href: `${BASE_PATH}/dashboard`, label: "Nasiya paneli", icon: Smartphone },
        { href: `${BASE_PATH}/shop`, label: "Savdo va ombor", icon: ShoppingCart },
        { href: "#profit", label: "Foyda va zarar", icon: TrendingUp },
        { href: "#collected", label: "Yig'ilgan pul", icon: Wallet },
        { href: "#expenses", label: "Xarajatlar", icon: Banknote },
        { href: "#sellers", label: "Sotuvchilar", icon: Users },
      ]}
      onLogout={() => void logout().then(() => setStatus("signed-out"))}
      actions={
        <>
          <input type="month" aria-label="Oy" className="input-field w-auto" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
          <a href={`${BASE_PATH}/shop`} className="btn-secondary"><ShoppingCart aria-hidden className="h-4 w-4" />Savdo</a>
          <a href={`${BASE_PATH}/api/finance/export?month=${month}`} className="btn-primary"><FileSpreadsheet aria-hidden className="h-4 w-4" />Excel</a>
        </>
      }
    >
      <NoticeBar notice={notice} onClose={() => setNotice(null)} />
      {report && (
        <>
          <div className="grid gap-6 xl:grid-cols-2">
            <PanelSection id="profit" title="Foyda va zarar" icon={TrendingUp}>
              <dl className="divide-y divide-line px-5 py-2 text-sm">
                <Line label="Savdo tushumi" sum={report.profit.revenue} />
                <Line label="Tannarx" sum={-report.profit.cost} />
                <Line label="Yalpi foyda" sum={report.profit.gross} isTotal />
                {report.expensesByCategory.map((c) => <Line key={c.label} label={c.label} sum={-c.sum} />)}
                <Line label="Sof foyda" sum={report.profit.net} isTotal />
              </dl>
              <p className="px-5 pb-4 text-xs leading-5 text-muted">Nasiya foydasi sotilgan kuni to&apos;liq hisoblanadi, puli esa keyin tushadi.</p>
              {report.unknownCost.count > 0 && (
                <p role="status" className="mx-5 mb-5 rounded-2xl border border-warn/30 bg-warn-soft px-4 py-3 text-sm leading-5 text-warn-ink">
                  {report.unknownCost.count} ta nasiya ({formatMoney(report.unknownCost.sum)}) hisobga kirmagan: telefon omborga kiritilmagan, tannarxi noma&apos;lum.
                </p>
              )}
            </PanelSection>

            <div className="flex flex-col gap-6">
              <PanelSection id="collected" title="Yig'ilgan pul" icon={Wallet}>
                <dl className="divide-y divide-line px-5 py-2 text-sm">
                  <Line label="Naqd savdo" sum={report.collected.cashSales} />
                  <Line label="Boshlang'ich to'lovlar" sum={report.collected.downPayments} />
                  <Line label="Nasiya to'lovlari (Payme va Click bilan)" sum={report.collected.installments} />
                  <Line label="Jami" sum={report.collected.total} isTotal />
                </dl>
              </PanelSection>
              <PanelSection id="now" title="Hozirgi holat" icon={Scale}>
                <dl className="divide-y divide-line px-5 py-2 text-sm">
                  <Line label="Ombordagi tovar, tannarxda" sum={report.now.stockAtCost} />
                  <Line label="Mijozlarning qarzi" sum={report.now.receivables} />
                </dl>
              </PanelSection>
            </div>
          </div>

          <PanelSection id="expenses" title="Xarajatlar" icon={Banknote} action={<button type="button" onClick={() => setIsAdding(true)} className="btn-primary"><Plus aria-hidden className="h-4 w-4" />Xarajat yozish</button>}>
            {report.expenses.length === 0 ? (
              <SectionMessage>Bu oyda xarajat yozilmagan.</SectionMessage>
            ) : (
              <table className="stack-table w-full text-sm">
                <thead><tr className={THEAD_ROW}>{["Turi", "Kun", "Summa", "Kim", ""].map((h) => <th key={h} className={TH}>{h}</th>)}</tr></thead>
                <tbody className={TBODY}>
                  {report.expenses.map((e) => (
                    <tr key={e.id}>
                      <td className={TD} data-full><p className="font-semibold text-ink">{e.category}</p>{e.note && <p className="break-words text-xs text-muted">{e.note}</p>}</td>
                      <td className={TD} data-label="Kun">{e.day.split("-").reverse().join(".")}</td>
                      <td className={`${TD} whitespace-nowrap font-mono font-semibold`} data-label="Summa">{formatMoney(e.amount)}</td>
                      <td className={TD} data-label="Kim">{e.author}</td>
                      <td className={TD} data-full>
                        {e.isFromTill ? <span className="badge-paid">Kassadan</span> : (
                          <button type="button" onClick={() => void remove(e.id, e.category)} className="btn-secondary px-3 text-xs" aria-label={`${e.category}, ${e.day}: o'chirish`}><Trash2 aria-hidden className="h-4 w-4 text-bad" /></button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </PanelSection>

          <PanelSection id="sellers" title="Sotuvchilar" icon={Users}>
            {report.sellers.length === 0 ? <SectionMessage>Bu oyda sotuv yo&apos;q.</SectionMessage> : <Groups rows={report.sellers} head="Sotuvchi" />}
            {report.branches.length > 1 && <div className="border-t border-line"><Groups rows={report.branches} head="Filial" /></div>}
          </PanelSection>
        </>
      )}
      {isAdding && (
        <FormDialog
          title="Xarajat yozish" icon={Banknote} submit="Saqlash" onClose={() => setIsAdding(false)}
          fields={[
            { key: "category", label: "Turi", options: Object.entries(EXPENSE_CATEGORIES) },
            { key: "amount", label: "Summa (so'm)", kind: "money", min: 1 },
            { key: "day", label: "Qaysi kuni", kind: "date", initial: tashkentDay(Date.now()) },
            { key: "note", label: "Izoh", optional: true },
          ]}
          hint={() => <p className="text-xs leading-5 text-muted">Bu yerga kassadan tashqari to&apos;langanini yozing. Kassadagi puldan to&apos;lasangiz, &quot;Savdo&quot; sahifasida &quot;Chiqim&quot; qiling: u bu yerda o&apos;zi ko&apos;rinadi.</p>}
          onSubmit={async (v) => {
            const failed = await send({ action: "add", ...v });
            if (!failed) {
              setIsAdding(false);
              setNotice({ tone: "ok", text: "Xarajat yozildi." });
            }
            return failed;
          }}
        />
      )}
    </PanelShell>
  );
}
