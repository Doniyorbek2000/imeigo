import crypto from "node:crypto";
import { prisma } from "./prisma";
import { withDb } from "./store";
import { TOPUP_MAX, TOPUP_MIN } from "./wallet";

/**
 * Wallet top-up through the Payme Merchant API (JSON-RPC 2.0, https://developer.help.paycom.uz/).
 * account.wallet is the user id; amounts arrive in tiyin. Live only when IMEGO's own cashbox keys are set:
 * PAYME_WALLET_MERCHANT_ID and PAYME_WALLET_KEY (PAYME_WALLET_TEST=on points checkout at the sandbox).
 */

export interface StoredWalletPaymeTx {
  id: string;
  userId: string;
  amount: number;
  state: number;
  reason: number | null;
  paymeTime: string;
  createTime: string;
  performTime: string | null;
  cancelTime: string | null;
}

const TX_TIMEOUT_MS = 12 * 60 * 60 * 1000;

export function isPaymeWalletConfigured(): boolean {
  return Boolean(process.env.PAYME_WALLET_MERCHANT_ID?.trim() && process.env.PAYME_WALLET_KEY?.trim());
}

/** Payme checkout page for topping up `amountSom`, returning to `returnUrl`. */
export function paymeCheckoutUrl(userId: string, amountSom: number, returnUrl: string): string {
  const host = process.env.PAYME_WALLET_TEST === "on" ? "https://checkout.test.paycom.uz" : "https://checkout.paycom.uz";
  const params = `m=${process.env.PAYME_WALLET_MERCHANT_ID?.trim()};ac.wallet=${userId};a=${amountSom * 100};c=${returnUrl}`;
  return `${host}/${Buffer.from(params).toString("base64")}`;
}

export function isPaymeAuthorized(header: string | null): boolean {
  const key = process.env.PAYME_WALLET_KEY?.trim();
  if (!key || !header) return false;
  const expected = Buffer.from(`Basic ${Buffer.from(`Paycom:${key}`).toString("base64")}`);
  const got = Buffer.from(header);
  return got.length === expected.length && crypto.timingSafeEqual(got, expected);
}

type Params = Record<string, unknown>;
type RpcError = { error: { code: number; message: { uz: string; ru: string; en: string }; data?: string } };
export type RpcResult = { result: unknown } | RpcError;

export const rpcError = (code: number, uz: string, data?: string): RpcError => ({
  error: { code, message: { uz, ru: uz, en: uz }, ...(data ? { data } : {}) },
});

const ms = (iso: string | null) => (iso ? new Date(iso).getTime() : 0);

function txView(tx: StoredWalletPaymeTx) {
  return { create_time: ms(tx.createTime), perform_time: ms(tx.performTime), cancel_time: ms(tx.cancelTime), transaction: tx.id, state: tx.state, reason: tx.reason };
}

/** The wallet owner for the account and amount, or a Payme error. */
async function checkAccount(params: Params): Promise<{ userId: string } | RpcError> {
  const account = params.account as Record<string, unknown> | undefined;
  const userId = typeof account?.wallet === "string" ? account.wallet.trim() : "";
  const { data: user } = await withDb(
    async () => (userId ? prisma.user.findUnique({ where: { id: userId }, select: { id: true, role: true } }) : null),
    (db) => ({ result: db.users.find((u) => u.id === userId) ?? null }),
  );
  if (!user || user.role === "ADMIN") return rpcError(-31050, "Hamyon topilmadi", "wallet");
  const amount = Number(params.amount);
  if (!Number.isInteger(amount) || amount % 100 !== 0 || amount < TOPUP_MIN * 100 || amount > TOPUP_MAX * 100) {
    return rpcError(-31001, "Noto'g'ri summa");
  }
  return { userId: user.id };
}

async function findTx(id: string): Promise<StoredWalletPaymeTx | null> {
  const { data } = await withDb<StoredWalletPaymeTx | null>(
    async () => {
      const row = await prisma.walletPaymeTx.findUnique({ where: { id } });
      return row
        ? {
            ...row,
            paymeTime: row.paymeTime.toISOString(),
            createTime: row.createTime.toISOString(),
            performTime: row.performTime?.toISOString() ?? null,
            cancelTime: row.cancelTime?.toISOString() ?? null,
          }
        : null;
    },
    (db) => ({ result: (db.walletPaymeTxs ?? []).find((t) => t.id === id) ?? null }),
  );
  return data;
}

/** Saves the transaction's new state; when `delta` is set, moves that many so'm in the same DB transaction. */
async function saveTx(tx: StoredWalletPaymeTx, fromState: number | null, delta = 0): Promise<boolean> {
  const date = (iso: string | null) => (iso ? new Date(iso) : null);
  const { data } = await withDb<boolean>(
    async () =>
      prisma.$transaction(async (db) => {
        const row = {
          userId: tx.userId,
          amount: tx.amount,
          state: tx.state,
          reason: tx.reason,
          paymeTime: new Date(tx.paymeTime),
          createTime: new Date(tx.createTime),
          performTime: date(tx.performTime),
          cancelTime: date(tx.cancelTime),
        };
        if (fromState === null) {
          await db.walletPaymeTx.create({ data: { id: tx.id, ...row } });
        } else if ((await db.walletPaymeTx.updateMany({ where: { id: tx.id, state: fromState }, data: row })).count !== 1) {
          return false;
        }
        if (delta !== 0) {
          const moved = await db.user.updateMany({
            where: { id: tx.userId, ...(delta < 0 ? { walletBalance: { gte: -delta } } : {}) },
            data: { walletBalance: { increment: delta } },
          });
          if (moved.count !== 1) throw new Error("WALLET_SPENT"); // rolls the state change back
          const user = await db.user.findUnique({ where: { id: tx.userId }, select: { walletBalance: true } });
          await db.walletTxn.create({
            data: {
              userId: tx.userId,
              amount: delta,
              balance: user?.walletBalance ?? 0,
              kind: delta > 0 ? "TOPUP" : "CHARGE",
              note: delta > 0 ? "Payme orqali to'ldirildi" : "Payme to'lovi bekor qilindi",
              createdBy: "payme",
            },
          });
        }
        return true;
      }),
    (db) => {
      const list = db.walletPaymeTxs ?? [];
      const idx = list.findIndex((t) => t.id === tx.id);
      if (fromState === null ? idx >= 0 : idx < 0 || list[idx].state !== fromState) return { result: false };
      const user = db.users.find((u) => u.id === tx.userId);
      const balance = (user?.walletBalance ?? 0) + delta;
      if (delta !== 0 && (!user || balance < 0)) throw new Error("WALLET_SPENT");
      db.walletPaymeTxs = fromState === null ? [...list, tx] : list.map((t, i) => (i === idx ? tx : t));
      if (delta !== 0 && user) {
        user.walletBalance = balance;
        db.walletTxns = [
          {
            id: `wtx_${tx.id}_${tx.state}`,
            userId: tx.userId,
            amount: delta,
            balance,
            kind: delta > 0 ? "TOPUP" : "CHARGE",
            note: delta > 0 ? "Payme orqali to'ldirildi" : "Payme to'lovi bekor qilindi",
            createdBy: "payme",
            createdAt: new Date().toISOString(),
          },
          ...(db.walletTxns ?? []),
        ];
      }
      return { result: true, dirty: true };
    },
  );
  return data;
}

export async function handlePaymeWallet(method: string, params: Params, now = Date.now()): Promise<RpcResult> {
  const id = typeof params.id === "string" ? params.id : "";
  const iso = new Date(now).toISOString();

  switch (method) {
    case "CheckPerformTransaction": {
      const acc = await checkAccount(params);
      return "error" in acc ? acc : { result: { allow: true } };
    }

    case "CreateTransaction": {
      const existing = await findTx(id);
      if (existing) {
        if (existing.state !== 1) return rpcError(-31008, "Tranzaksiyani bajarib bo'lmaydi");
        if (now - ms(existing.createTime) > TX_TIMEOUT_MS) {
          await saveTx({ ...existing, state: -1, reason: 4, cancelTime: iso }, 1);
          return rpcError(-31008, "Tranzaksiya muddati o'tgan");
        }
        return { result: txView(existing) };
      }
      if (!id) return rpcError(-31003, "Tranzaksiya topilmadi");
      const acc = await checkAccount(params);
      if ("error" in acc) return acc;
      const tx: StoredWalletPaymeTx = {
        id,
        userId: acc.userId,
        amount: Number(params.amount),
        state: 1,
        reason: null,
        paymeTime: new Date(Number(params.time) || now).toISOString(),
        createTime: iso,
        performTime: null,
        cancelTime: null,
      };
      if (!(await saveTx(tx, null))) return { result: txView((await findTx(id)) ?? tx) };
      return { result: txView(tx) };
    }

    case "PerformTransaction": {
      const tx = await findTx(id);
      if (!tx) return rpcError(-31003, "Tranzaksiya topilmadi");
      if (tx.state === 2) return { result: txView(tx) };
      if (tx.state !== 1) return rpcError(-31008, "Tranzaksiyani bajarib bo'lmaydi");
      if (now - ms(tx.createTime) > TX_TIMEOUT_MS) {
        await saveTx({ ...tx, state: -1, reason: 4, cancelTime: iso }, 1);
        return rpcError(-31008, "Tranzaksiya muddati o'tgan");
      }
      const done = { ...tx, state: 2, performTime: iso };
      // Conditional on state 1: a repeated Perform cannot credit twice.
      if (!(await saveTx(done, 1, tx.amount / 100))) return { result: txView((await findTx(id)) ?? done) };
      return { result: txView(done) };
    }

    case "CancelTransaction": {
      const tx = await findTx(id);
      if (!tx) return rpcError(-31003, "Tranzaksiya topilmadi");
      if (tx.state < 0) return { result: txView(tx) };
      const reason = Number(params.reason) || null;
      if (tx.state === 1) {
        const cancelled = { ...tx, state: -1, reason, cancelTime: iso };
        await saveTx(cancelled, 1);
        return { result: txView(cancelled) };
      }
      // Performed: take the money back only if it was not spent yet.
      const cancelled = { ...tx, state: -2, reason, cancelTime: iso };
      try {
        if (!(await saveTx(cancelled, 2, -tx.amount / 100))) return { result: txView((await findTx(id)) ?? cancelled) };
      } catch (err) {
        if (err instanceof Error && err.message === "WALLET_SPENT") return rpcError(-31007, "Mablag' ishlatilgan, bekor qilib bo'lmaydi");
        throw err;
      }
      return { result: txView(cancelled) };
    }

    case "CheckTransaction": {
      const tx = await findTx(id);
      return tx ? { result: txView(tx) } : rpcError(-31003, "Tranzaksiya topilmadi");
    }

    case "GetStatement": {
      const from = Number(params.from);
      const to = Number(params.to);
      const { data } = await withDb<StoredWalletPaymeTx[]>(
        async () =>
          (
            await prisma.walletPaymeTx.findMany({
              where: { paymeTime: { gte: new Date(from), lte: new Date(to) } },
              orderBy: { paymeTime: "asc" },
              take: 1000,
            })
          ).map((r) => ({
            ...r,
            paymeTime: r.paymeTime.toISOString(),
            createTime: r.createTime.toISOString(),
            performTime: r.performTime?.toISOString() ?? null,
            cancelTime: r.cancelTime?.toISOString() ?? null,
          })),
        (db) => ({ result: (db.walletPaymeTxs ?? []).filter((t) => ms(t.paymeTime) >= from && ms(t.paymeTime) <= to) }),
      );
      return {
        result: {
          transactions: data.map((t) => ({ id: t.id, time: ms(t.paymeTime), amount: t.amount, account: { wallet: t.userId }, ...txView(t) })),
        },
      };
    }

    default:
      return rpcError(-32601, "Metod topilmadi");
  }
}
