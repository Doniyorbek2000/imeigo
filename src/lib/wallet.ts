import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { makeId, withDb, type DemoDbShape } from "./store";

/**
 * Prepaid wallet: saving a phone, removing it, taking it over from its owner and a store's IMEI record are
 * each paid from the account's balance in so'm (2000 for everyone since 2026-12-24; checks stay free). Charging is off until WALLET_CHARGING=on, so it can ship before payments do.
 */

export type WalletKind = "TOPUP" | "CHARGE" | "REFUND" | "BONUS";
type Role = "USER" | "PARTNER" | "ADMIN";

export interface StoredWalletTxn {
  id: string;
  userId: string;
  amount: number;
  balance: number;
  kind: WalletKind;
  note: string | null;
  createdBy: string | null;
  ref?: string | null;
  createdAt: string;
}

export const TOPUP_MIN = 1_000;
export const TOPUP_MAX = 10_000_000;
const DEFAULT_PRICES: Record<Role, number> = { USER: 2_000, PARTNER: 2_000, ADMIN: 0 };
const HISTORY_LIMIT = 30;

export function isWalletCharging(): boolean {
  return process.env.WALLET_CHARGING === "on";
}

/** Price of one record for the role, in so'm; 0 while charging is off. Env WALLET_PRICE_USER / _PARTNER override. */
export function recordPrice(role: Role): number {
  if (!isWalletCharging() || role === "ADMIN") return 0;
  const fromEnv = Number(process.env[`WALLET_PRICE_${role}`]);
  return Number.isInteger(fromEnv) && fromEnv >= 0 ? fromEnv : DEFAULT_PRICES[role];
}

export type ApplyResult = { ok: true; balance: number } | { ok: false; balance: number };

/**
 * Changes the balance and writes the ledger line in one transaction. A debit only applies while the
 * balance covers it (conditional update), so parallel charges can never overdraw.
 */
export async function applyWalletChange(input: {
  userId: string;
  amount: number;
  kind: WalletKind;
  note: string | null;
  createdBy: string | null;
}): Promise<ApplyResult> {
  if (!Number.isInteger(input.amount) || input.amount === 0) throw new Error("wallet amount must be a non-zero integer");
  const { data } = await withDb<ApplyResult>(
    async () =>
      prisma.$transaction(async (tx) => {
        const changed = await tx.user.updateMany({
          where: { id: input.userId, ...(input.amount < 0 ? { walletBalance: { gte: -input.amount } } : {}) },
          data: { walletBalance: { increment: input.amount } },
        });
        const user = await tx.user.findUnique({ where: { id: input.userId }, select: { walletBalance: true } });
        if (changed.count === 0) return { ok: false as const, balance: user?.walletBalance ?? 0 };
        const balance = user?.walletBalance ?? 0;
        await tx.walletTxn.create({ data: { ...input, balance } });
        return { ok: true as const, balance };
      }),
    (db) => {
      const user = db.users.find((u) => u.id === input.userId);
      const current = user?.walletBalance ?? 0;
      if (!user || current + input.amount < 0) return { result: { ok: false, balance: current } };
      const balance = current + input.amount;
      user.walletBalance = balance;
      db.walletTxns = [
        { id: makeId("wtx"), ...input, balance, createdAt: new Date().toISOString() },
        ...(db.walletTxns ?? []),
      ];
      return { result: { ok: true, balance }, dirty: true };
    },
  );
  return data;
}

export interface LedgerLine {
  userId: string;
  amount: number;
  kind: WalletKind;
  note: string | null;
  createdBy: string | null;
  ref?: string | null;
}

/** Thrown when a debit would overdraw (or the account is gone); inside a DB transaction it rolls everything back. */
export const WALLET_SPENT = "WALLET_SPENT";

/** Inside a DB transaction: moves the balance and writes the ledger line. Returns the new balance. */
export async function ledgerMoveTx(db: Prisma.TransactionClient, line: LedgerLine): Promise<number> {
  const moved = await db.user.updateMany({
    where: { id: line.userId, ...(line.amount < 0 ? { walletBalance: { gte: -line.amount } } : {}) },
    data: { walletBalance: { increment: line.amount } },
  });
  if (moved.count !== 1) throw new Error(WALLET_SPENT);
  const user = await db.user.findUnique({ where: { id: line.userId }, select: { walletBalance: true } });
  const balance = user?.walletBalance ?? 0;
  await db.walletTxn.create({ data: { ...line, balance } });
  return balance;
}

/** Same as ledgerMoveTx for the local JSON DB; checks before it changes anything, so a throw leaves no trace. */
export function ledgerMoveDemo(db: DemoDbShape, line: LedgerLine, id = makeId("wtx")): number {
  const user = db.users.find((u) => u.id === line.userId);
  const balance = (user?.walletBalance ?? 0) + line.amount;
  if (!user || balance < 0) throw new Error(WALLET_SPENT);
  user.walletBalance = balance;
  db.walletTxns = [{ id, ...line, balance, createdAt: new Date().toISOString() }, ...(db.walletTxns ?? [])];
  return balance;
}

/** Who a wallet belongs to (for receipts and admin alerts); null when there is no such account. */
export async function walletOwner(userId: string): Promise<{ id: string; name: string; phone: string | null; role: Role; balance: number } | null> {
  const { data } = await withDb(
    async () => {
      const u = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true, phone: true, role: true, walletBalance: true } });
      return u ? { id: u.id, name: u.name, phone: u.phone, role: u.role as Role, balance: u.walletBalance } : null;
    },
    (db) => {
      const u = db.users.find((x) => x.id === userId);
      return { result: u ? { id: u.id, name: u.name, phone: u.phone ?? null, role: u.role as Role, balance: u.walletBalance ?? 0 } : null };
    },
  );
  return data;
}

export type ChargeResult ={ charged: number } | { error: "INSUFFICIENT_FUNDS"; price: number; balance: number };

/** Takes the price of one record; `charged` is 0 when the role or the config makes it free. */
export async function chargeForRecord(userId: string, role: Role, note: string): Promise<ChargeResult> {
  const price = recordPrice(role);
  if (price === 0) return { charged: 0 };
  const result = await applyWalletChange({ userId, amount: -price, kind: "CHARGE", note, createdBy: null });
  return result.ok ? { charged: price } : { error: "INSUFFICIENT_FUNDS", price, balance: result.balance };
}

/** Gives back a charge whose record was not created after all. */
export async function refundCharge(userId: string, amount: number, note: string): Promise<void> {
  if (amount > 0) await applyWalletChange({ userId, amount, kind: "REFUND", note, createdBy: null });
}

export interface WalletView {
  balance: number;
  charging: boolean;
  price: number;
  history: StoredWalletTxn[];
}

export async function getWallet(userId: string, role: Role): Promise<WalletView> {
  const { data } = await withDb<{ balance: number; history: StoredWalletTxn[] }>(
    async () => {
      const [user, rows] = await Promise.all([
        prisma.user.findUnique({ where: { id: userId }, select: { walletBalance: true } }),
        prisma.walletTxn.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: HISTORY_LIMIT }),
      ]);
      return {
        balance: user?.walletBalance ?? 0,
        history: rows.map((r) => ({ ...r, kind: r.kind as WalletKind, createdAt: r.createdAt.toISOString() })),
      };
    },
    (db) => ({
      result: {
        balance: db.users.find((u) => u.id === userId)?.walletBalance ?? 0,
        history: (db.walletTxns ?? []).filter((t) => t.userId === userId).slice(0, HISTORY_LIMIT),
      },
    }),
  );
  return { ...data, charging: isWalletCharging(), price: recordPrice(role) };
}

/** Admin credit (or, with a negative amount, a correction that cannot overdraw). */
export async function adminTopUp(userId: string, amount: number, adminName: string, note: string | null): Promise<ApplyResult | { error: "BAD_AMOUNT" }> {
  if (!Number.isInteger(amount) || amount === 0 || Math.abs(amount) > TOPUP_MAX) return { error: "BAD_AMOUNT" };
  return applyWalletChange({ userId, amount, kind: amount > 0 ? "TOPUP" : "CHARGE", note: note ?? "Admin", createdBy: adminName });
}
