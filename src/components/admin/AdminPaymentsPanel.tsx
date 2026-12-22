"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, RefreshCw, Wallet } from "lucide-react";
import { toCsv } from "@/lib/csv";
import type { PaymentRow, PaymentsReport, PaymentStatus, PeriodTotals } from "@/lib/payments-report";
import { ADMIN_ITEM, AdminChip, AdminSection, BTN_NEUTRAL_SOFT } from "./AdminUi";

const som = (n: number) => `${n.toLocaleString("ru-RU").replace(/,/g, " ")} so'm`;
const when = (iso: string) => new Date(iso).toLocaleString("ru-RU", { dateStyle: "short", timeStyle: "short" });

const STATUS: Record<PaymentStatus, { label: string; tone: "emerald" | "amber" | "slate" | "rose" }> = {
  PAID: { label: "To'langan", tone: "emerald" },
  PENDING: { label: "Kutilmoqda", tone: "amber" },
  CANCELLED: { label: "Bekor qilingan", tone: "slate" },
  REFUNDED: { label: "Qaytarilgan", tone: "rose" },
};

type Filter = "all" | "payme" | "click" | "problem";
const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "Hammasi" },
  { key: "payme", label: "Payme" },
  { key: "click", label: "Click" },
  { key: "problem", label: "Bekor / qaytarilgan" },
];

function paymentsCsv(rows: PaymentRow[]): string {
  const head = ["Sana", "Tizim", "Tranzaksiya", "Chek", "Foydalanuvchi", "Telefon", "Summa (so'm)", "Holat", "To'langan vaqti"];
  return toCsv(head, rows.map((r) => [r.createdAt, r.provider, r.id, r.receipt, r.userName, r.userPhone, r.amount, STATUS[r.status].label, r.paidAt]));
}

/** Wallet income by provider (today / 7 / 30 days), whether Payme and Click are live, and the payment log with CSV export. */
export function AdminPaymentsPanel() {
  const [report, setReport] = useState<PaymentsReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");

  const load = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/payments", { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      setReport((await res.json()) as PaymentsReport);
    } catch {
      setError("To'lovlarni yuklab bo'lmadi. Qayta urinib ko'ring.");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const rows = useMemo(() => {
    const all = report?.rows ?? [];
    if (filter === "problem") return all.filter((r) => r.status === "CANCELLED" || r.status === "REFUNDED");
    return filter === "all" ? all : all.filter((r) => r.provider === filter);
  }, [report, filter]);

  const exportCsv = () => {
    const blob = new Blob([paymentsCsv(rows)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement("a"), { href: url, download: `imego-tolovlar-${new Date().toISOString().slice(0, 10)}.csv` });
    a.click();
    URL.revokeObjectURL(url);
  };

  const p = report?.providers;
  return (
    <AdminSection
      id="admin-payments"
      title="To'lovlar"
      icon={Wallet}
      chip={
        <button type="button" onClick={() => void load()} disabled={busy} className={BTN_NEUTRAL_SOFT} aria-label="Yangilash">
          <RefreshCw aria-hidden className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
        </button>
      }
    >
      {p && (
        <div className="flex flex-wrap gap-2">
          <AdminChip tone={p.payme ? "emerald" : "slate"}>Payme: {p.payme ? (p.paymeTest ? "sinov rejimi" : "ulangan") : "sozlanmagan"}</AdminChip>
          <AdminChip tone={p.click ? "emerald" : "slate"}>Click: {p.click ? "ulangan" : "shartnoma kutilmoqda"}</AdminChip>
          <AdminChip tone={p.applePay ? "emerald" : "slate"}>Apple Pay (Click orqali): {p.applePay ? "yoqilgan" : "o'chiq"}</AdminChip>
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm font-semibold text-rose-700 dark:text-rose-300">
          {error}
        </p>
      )}

      {report && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Totals title="Bugun" t={report.today} />
            <Totals title="7 kun" t={report.week} />
            <Totals title="30 kun" t={report.month} />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                aria-pressed={filter === f.key}
                onClick={() => setFilter(f.key)}
                className="min-h-9 rounded-full bg-slate-100 px-3 text-xs font-semibold text-slate-800 aria-pressed:bg-teal-700 aria-pressed:text-white dark:bg-slate-800 dark:text-slate-100"
              >
                {f.label}
              </button>
            ))}
            <button type="button" onClick={exportCsv} disabled={rows.length === 0} className={`${BTN_NEUTRAL_SOFT} ml-auto`}>
              <Download aria-hidden className="h-3.5 w-3.5" />
              CSV
            </button>
          </div>

          {rows.length === 0 ? (
            <p className="text-sm text-slate-600 dark:text-slate-400">Oxirgi 30 kunda to'lov yo'q.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {rows.map((r) => (
                <li key={`${r.provider}:${r.id}`} className={`${ADMIN_ITEM} flex flex-wrap items-center gap-x-3 gap-y-1`}>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-slate-900 dark:text-white">
                      {r.userName ?? "O'chirilgan hisob"}
                      {r.userPhone ? <span className="font-normal text-slate-600 dark:text-slate-400"> · {r.userPhone}</span> : null}
                    </span>
                    <span className="block truncate text-xs text-slate-600 dark:text-slate-400">
                      {r.provider === "payme" ? "Payme" : "Click"} · {when(r.createdAt)}
                      {r.receipt ? ` · chek № ${r.receipt}` : ""} · {r.id}
                    </span>
                  </span>
                  <AdminChip tone={STATUS[r.status].tone}>{STATUS[r.status].label}</AdminChip>
                  <span className="text-sm font-bold tabular-nums text-slate-900 dark:text-white">{som(r.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </AdminSection>
  );
}

function Totals({ title, t }: { title: string; t: PeriodTotals }) {
  return (
    <div className={ADMIN_ITEM}>
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">{title}</p>
      <p className="mt-1 text-xl font-extrabold tabular-nums text-slate-900 dark:text-white">{som(t.payme + t.click)}</p>
      <p className="text-xs text-slate-600 dark:text-slate-400">{t.count} ta to'lov</p>
      <dl className="mt-2 space-y-0.5 text-xs tabular-nums text-slate-700 dark:text-slate-300">
        <div className="flex justify-between">
          <dt>Payme</dt>
          <dd>{som(t.payme)}</dd>
        </div>
        <div className="flex justify-between">
          <dt>Click</dt>
          <dd>{som(t.click)}</dd>
        </div>
        <div className="flex justify-between text-slate-500 dark:text-slate-400">
          <dt>Admin qo'lda</dt>
          <dd>{som(t.admin)}</dd>
        </div>
      </dl>
    </div>
  );
}
