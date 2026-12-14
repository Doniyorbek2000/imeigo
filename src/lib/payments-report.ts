import { prisma } from "./prisma";
import { withDb } from "./store";
import { topupProviders, type TopupProviders } from "./wallet-checkout";

/** Admin view of wallet money: what Payme and Click brought in (and what admins added by hand), plus the latest payments. */

export type PaymentStatus = "PAID" | "PENDING" | "CANCELLED" | "REFUNDED";
export type PaymentSource = "payme" | "click";

export interface PaymentRow {
  id: string;
  provider: PaymentSource;
  userId: string;
  userName: string | null;
  userPhone: string | null;
  amount: number; // so'm
  status: PaymentStatus;
  receipt: string | null;
  createdAt: string;
  paidAt: string | null;
}

export interface PeriodTotals {
  payme: number;
  click: number;
  admin: number;
  count: number;
}

export interface PaymentsReport {
  providers: TopupProviders;
  today: PeriodTotals;
  week: PeriodTotals;
  month: PeriodTotals;
  rows: PaymentRow[];
}

const DAY_MS = 24 * 60 * 60 * 1000;
const TASHKENT_OFFSET_MS = 5 * 60 * 60 * 1000; // UTC+5, no DST
const ROW_LIMIT = 200;

/** Start of the current day in Tashkent, as a UTC instant. */
export function tashkentDayStart(now: number): number {
  return Math.floor((now + TASHKENT_OFFSET_MS) / DAY_MS) * DAY_MS - TASHKENT_OFFSET_MS;
}

const PAYME_STATUS: Record<number, PaymentStatus> = { 1: "PENDING", 2: "PAID", [-1]: "CANCELLED", [-2]: "REFUNDED" };
const CLICK_STATUS: Record<number, PaymentStatus> = { 0: "PENDING", 1: "PAID", [-1]: "CANCELLED" };

type RawRows = {
  payme: { id: string; userId: string; amount: number; state: number; createTime: string; performTime: string | null }[];
  click: { id: string; userId: string; amount: number; state: number; paydocId: string | null; createTime: string; completeTime: string | null }[];
  admin: { amount: number; createdAt: string }[];
  users: { id: string; name: string; phone: string | null }[];
};

async function loadRaw(since: Date): Promise<RawRows> {
  const { data } = await withDb<RawRows>(
    async () => {
      const [payme, click, admin] = await Promise.all([
        prisma.walletPaymeTx.findMany({ where: { createTime: { gte: since } }, orderBy: { createTime: "desc" }, take: 2000 }),
        prisma.walletClickTx.findMany({ where: { createTime: { gte: since } }, orderBy: { createTime: "desc" }, take: 2000 }),
        prisma.walletTxn.findMany({
          where: { kind: "TOPUP", createdAt: { gte: since }, NOT: { createdBy: { in: ["payme", "click"] } } },
          select: { amount: true, createdAt: true },
        }),
      ]);
      const ids = [...new Set([...payme, ...click].map((r) => r.userId))];
      const users = ids.length ? await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, phone: true } }) : [];
      const iso = (d: Date | null) => d?.toISOString() ?? null;
      return {
        payme: payme.map((r) => ({ ...r, createTime: r.createTime.toISOString(), performTime: iso(r.performTime) })),
        click: click.map((r) => ({ ...r, createTime: r.createTime.toISOString(), completeTime: iso(r.completeTime) })),
        admin: admin.map((r) => ({ amount: r.amount, createdAt: r.createdAt.toISOString() })),
        users,
      };
    },
    (db) => {
      const after = (iso: string) => new Date(iso) >= since;
      return {
        result: {
          payme: (db.walletPaymeTxs ?? []).filter((r) => after(r.createTime)),
          click: (db.walletClickTxs ?? []).filter((r) => after(r.createTime)),
          admin: (db.walletTxns ?? []).filter((r) => r.kind === "TOPUP" && !["payme", "click"].includes(r.createdBy ?? "") && after(r.createdAt)),
          users: db.users.map((u) => ({ id: u.id, name: u.name, phone: u.phone })),
        },
      };
    },
  );
  return data;
}

export async function getPaymentsReport(now = Date.now()): Promise<PaymentsReport> {
  const dayStart = tashkentDayStart(now);
  const starts = { today: dayStart, week: dayStart - 6 * DAY_MS, month: dayStart - 29 * DAY_MS };
  const raw = await loadRaw(new Date(starts.month));
  const users = new Map(raw.users.map((u) => [u.id, u]));

  const rows: PaymentRow[] = [
    ...raw.payme.map((r) => ({
      id: r.id,
      provider: "payme" as const,
      userId: r.userId,
      amount: r.amount / 100,
      status: PAYME_STATUS[r.state] ?? "PENDING",
      receipt: null,
      createdAt: r.createTime,
      paidAt: r.performTime,
    })),
    ...raw.click.map((r) => ({
      id: r.id,
      provider: "click" as const,
      userId: r.userId,
      amount: r.amount,
      status: CLICK_STATUS[r.state] ?? "PENDING",
      receipt: r.paydocId,
      createdAt: r.createTime,
      paidAt: r.completeTime,
    })),
  ]
    .map((r) => ({ ...r, userName: users.get(r.userId)?.name ?? null, userPhone: users.get(r.userId)?.phone ?? null }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const totals = (from: number): PeriodTotals => {
    // A refunded Payme payment was paid once and taken back, so it no longer counts as income.
    const paid = rows.filter((r) => r.status === "PAID" && r.paidAt && new Date(r.paidAt).getTime() >= from);
    const sum = (p: PaymentSource) => paid.filter((r) => r.provider === p).reduce((s, r) => s + r.amount, 0);
    return {
      payme: sum("payme"),
      click: sum("click"),
      admin: raw.admin.filter((r) => new Date(r.createdAt).getTime() >= from).reduce((s, r) => s + r.amount, 0),
      count: paid.length,
    };
  };

  return { providers: topupProviders(), today: totals(starts.today), week: totals(starts.week), month: totals(starts.month), rows: rows.slice(0, ROW_LIMIT) };
}
