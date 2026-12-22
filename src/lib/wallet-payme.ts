import crypto from "node:crypto";
import { prisma } from "./prisma";
import { withDb } from "./store";
import { announceWalletPayment } from "./telegram/events";
import { creditPromoDemo, creditPromoTx } from "./promo";
import { ledgerMoveDemo, ledgerMoveTx, TOPUP_MAX, TOPUP_MIN, WALLET_SPENT } from "./wallet";

/**
 * Wallet top-up through the Payme Merchant API (JSON-RPC 2.0, https://developer.help.paycom.uz/).
 * The TGROUP cashbox is shared with UZARO, whose account field is order_id, so ours is "imego-<user id>" in the same
 * field; deploy/payme-switch sends us only those. Amounts arrive in tiyin. Live only when the cashbox keys are set:
 * PAYME_WALLET_MERCHANT_ID and PAYME_WALLET_KEY (PAYME_WALLET_TEST=on points checkout at the sandbox).
 * Many payments may go to one wallet, so there is no order to lock.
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
  /** So'm a promo credited on top at Perform (demo DB; Postgres keeps it in the row's `bonus`). */
  bonus?: number;
}

const ACCOUNT_PREFIX = "imego-";
/** What Payme carries as account.order_id for this user's wallet. */
export const paymeAccount = (userId: string): string => `${ACCOUNT_PREFIX}${userId}`;

const TX_TIMEOUT_MS = 12 * 60 * 60 * 1000;
// Payme Merchant API docs: calls come from 185.234.113.1-15.
const DEFAULT_PAYME_NETWORKS = "185.234.113.0/28";

export function isPaymeWalletConfigured(): boolean {
  return Boolean(process.env.PAYME_WALLET_MERCHANT_ID?.trim() && process.env.PAYME_WALLET_KEY?.trim());
}

export function isPaymeTestMode(): boolean {
  return process.env.PAYME_WALLET_TEST === "on";
}

/** Payme checkout page for topping up `amountSom`, returning to `returnUrl` (which must not contain ";"). */
export function paymeCheckoutUrl(userId: string, amountSom: number, returnUrl: string, lang: "uz" | "ru" | "en" = "uz"): string {
  const host = isPaymeTestMode() ? "https://checkout.test.paycom.uz" : "https://checkout.paycom.uz";
  const params = `m=${process.env.PAYME_WALLET_MERCHANT_ID?.trim()};ac.order_id=${paymeAccount(userId)};a=${amountSom * 100};l=${lang};c=${returnUrl}`;
  return `${host}/${Buffer.from(params).toString("base64")}`;
}

export function isPaymeAuthorized(header: string | null): boolean {
  const key = process.env.PAYME_WALLET_KEY?.trim();
  if (!key || !header) return false;
  const expected = Buffer.from(`Basic ${Buffer.from(`Paycom:${key}`).toString("base64")}`);
  const got = Buffer.from(header);
  return got.length === expected.length && crypto.timingSafeEqual(got, expected);
}

function ipv4ToInt(ip: string): number | null {
  const parts = ip.replace(/^::ffff:/i, "").split(".");
  if (parts.length !== 4 || parts.some((p) => !/^\d{1,3}$/.test(p) || Number(p) > 255)) return null;
  return parts.reduce((acc, p) => acc * 256 + Number(p), 0);
}

/** True when the IPv4 address is inside one of the comma-separated CIDRs (a bare address counts as /32). */
export function ipInNetworks(ip: string, networks: string): boolean {
  const addr = ipv4ToInt(ip);
  if (addr === null) return false;
  return networks
    .split(",")
    .map((n) => n.trim())
    .filter(Boolean)
    .some((net) => {
      const [base, bitsRaw] = net.split("/");
      const start = ipv4ToInt(base);
      const bits = bitsRaw === undefined ? 32 : Number(bitsRaw);
      if (start === null || !Number.isInteger(bits) || bits < 0 || bits > 32) return false;
      const size = 2 ** (32 - bits);
      return addr >= Math.floor(start / size) * size && addr < Math.floor(start / size) * size + size;
    });
}

/**
 * Whether a call may come from this address. An unlisted caller is always logged; it is refused only with
 * PAYME_ENFORCE_IPS=on, so turn that on after a real payment has shown the address nginx passes through.
 */
export function isPaymeCallerAllowed(ip: string): boolean {
  if (ipInNetworks(ip, process.env.PAYME_ALLOWED_IPS?.trim() || DEFAULT_PAYME_NETWORKS)) return true;
  const enforce = process.env.PAYME_ENFORCE_IPS === "on";
  console.warn(`[payme/wallet] call from unlisted address ${ip} (${enforce ? "refused" : "allowed"})`);
  return !enforce;
}

type Params = Record<string, unknown>;
type Message = { uz: string; ru: string; en: string };
type RpcError = { error: { code: number; message: Message; data?: string } };
export type RpcResult = { result: unknown } | RpcError;

const MESSAGES: Record<number, Message> = {
  [-32700]: { uz: "So'rovni o'qib bo'lmadi", ru: "Ошибка разбора запроса", en: "Parse error" },
  [-32600]: { uz: "Noto'g'ri so'rov", ru: "Неверный запрос", en: "Invalid request" },
  [-32601]: { uz: "Metod topilmadi", ru: "Метод не найден", en: "Method not found" },
  [-32504]: { uz: "Ruxsat yo'q", ru: "Недостаточно привилегий", en: "Insufficient privileges" },
  [-32400]: { uz: "Tizim xatosi", ru: "Системная ошибка", en: "System error" },
  [-31001]: { uz: "Noto'g'ri summa", ru: "Неверная сумма", en: "Wrong amount" },
  [-31003]: { uz: "Tranzaksiya topilmadi", ru: "Транзакция не найдена", en: "Transaction not found" },
  [-31007]: { uz: "Mablag' ishlatilgan, bekor qilib bo'lmaydi", ru: "Средства израсходованы, отмена невозможна", en: "Funds already spent, cannot cancel" },
  [-31008]: { uz: "Amalni bajarib bo'lmaydi", ru: "Невозможно выполнить операцию", en: "Cannot perform operation" },
  [-31050]: { uz: "Hamyon topilmadi", ru: "Кошелёк не найден", en: "Wallet not found" },
};

export const rpcError = (code: number, data?: string): RpcError => ({
  error: { code, message: MESSAGES[code] ?? MESSAGES[-32400], ...(data ? { data } : {}) },
});

const ms = (iso: string | null) => (iso ? new Date(iso).getTime() : 0);

function txView(tx: StoredWalletPaymeTx) {
  return { create_time: ms(tx.createTime), perform_time: ms(tx.performTime), cancel_time: ms(tx.cancelTime), transaction: tx.id, state: tx.state, reason: tx.reason };
}

/** The wallet owner for the account and amount, or a Payme error. */
async function checkAccount(params: Params): Promise<{ userId: string } | RpcError> {
  const account = params.account as Record<string, unknown> | undefined;
  const orderId = typeof account?.order_id === "string" ? account.order_id.trim() : "";
  const userId = orderId.startsWith(ACCOUNT_PREFIX) ? orderId.slice(ACCOUNT_PREFIX.length) : "";
  const { data: user } = await withDb(
    async () => (userId ? prisma.user.findUnique({ where: { id: userId }, select: { id: true, role: true } }) : null),
    (db) => ({ result: db.users.find((u) => u.id === userId) ?? null }),
  );
  if (!user || user.role === "ADMIN") return rpcError(-31050, "order_id");
  const amount = Number(params.amount);
  if (!Number.isInteger(amount) || amount % 100 !== 0 || amount < TOPUP_MIN * 100 || amount > TOPUP_MAX * 100) {
    return rpcError(-31001, "amount");
  }
  return { userId: user.id };
}

function fromRow(row: { paymeTime: Date; createTime: Date; performTime: Date | null; cancelTime: Date | null } & Omit<StoredWalletPaymeTx, "paymeTime" | "createTime" | "performTime" | "cancelTime">): StoredWalletPaymeTx {
  return {
    ...row,
    paymeTime: row.paymeTime.toISOString(),
    createTime: row.createTime.toISOString(),
    performTime: row.performTime?.toISOString() ?? null,
    cancelTime: row.cancelTime?.toISOString() ?? null,
  };
}

async function findTx(id: string): Promise<StoredWalletPaymeTx | null> {
  const { data } = await withDb<StoredWalletPaymeTx | null>(
    async () => {
      const row = await prisma.walletPaymeTx.findUnique({ where: { id } });
      return row ? fromRow(row) : null;
    },
    (db) => ({ result: (db.walletPaymeTxs ?? []).find((t) => t.id === id) ?? null }),
  );
  return data;
}

const ledgerNote = (delta: number) => (delta > 0 ? "Payme orqali to'ldirildi" : "Payme to'lovi bekor qilindi");

/** Saves the transaction's new state; when `delta` is set, moves that many so'm in the same DB transaction. */
async function saveTx(tx: StoredWalletPaymeTx, fromState: number | null, delta = 0): Promise<boolean> {
  const date = (iso: string | null) => (iso ? new Date(iso) : null);
  const line = { userId: tx.userId, amount: delta, kind: delta > 0 ? ("TOPUP" as const) : ("CHARGE" as const), note: ledgerNote(delta), createdBy: "payme" };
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
        // A cancel after Perform takes the promo bonus back too (read before the row is overwritten).
        const bonusBack = delta < 0 ? ((await db.walletPaymeTx.findUnique({ where: { id: tx.id }, select: { bonus: true } }))?.bonus ?? 0) : 0;
        if (fromState === null) {
          await db.walletPaymeTx.create({ data: { id: tx.id, ...row } });
        } else if ((await db.walletPaymeTx.updateMany({ where: { id: tx.id, state: fromState }, data: row })).count !== 1) {
          return false;
        }
        if (delta !== 0) await ledgerMoveTx(db, line); // throws WALLET_SPENT, which rolls the state change back
        if (delta > 0) {
          const bonus = await creditPromoTx(db, tx.userId, delta, "payme");
          if (bonus > 0) await db.walletPaymeTx.update({ where: { id: tx.id }, data: { bonus } });
        }
        if (bonusBack > 0) await ledgerMoveTx(db, { ...line, amount: -bonusBack, note: "Aksiya bonusi qaytarildi" });
        return true;
      }).catch((err) => {
        // Payme repeated CreateTransaction while the first was still being saved.
        if (fromState === null && (err as { code?: string }).code === "P2002") return false;
        throw err;
      }),
    (db) => {
      const list = db.walletPaymeTxs ?? [];
      const idx = list.findIndex((t) => t.id === tx.id);
      if (fromState === null ? idx >= 0 : idx < 0 || list[idx].state !== fromState) return { result: false };
      const bonusBack = delta < 0 ? (list[idx].bonus ?? 0) : 0;
      // ledgerMoveDemo checks before it writes: a cancel that cannot take everything back changes nothing.
      if (delta < 0 && (db.users.find((u) => u.id === tx.userId)?.walletBalance ?? 0) < -delta + bonusBack) throw new Error(WALLET_SPENT);
      if (delta !== 0) ledgerMoveDemo(db, line, `wtx_${tx.id}_${tx.state}`);
      const bonus = delta > 0 ? creditPromoDemo(db, tx.userId, delta, "payme") : 0;
      if (bonusBack > 0) ledgerMoveDemo(db, { ...line, amount: -bonusBack, note: "Aksiya bonusi qaytarildi" });
      const saved = { ...tx, bonus: delta > 0 ? bonus : (list[idx]?.bonus ?? 0) };
      db.walletPaymeTxs = fromState === null ? [...list, saved] : list.map((t, i) => (i === idx ? saved : t));
      return { result: true, dirty: true };
    },
  );
  return data;
}

/** Payme waits for our answer, so the Telegram receipt goes out without holding it up. */
function announceLater(tx: StoredWalletPaymeTx, sign: 1 | -1): void {
  void announceWalletPayment(tx.userId, (sign * tx.amount) / 100, "Payme", `Payme ${tx.id}`);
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
      if (!id) return rpcError(-32600, "id");
      const existing = await findTx(id);
      if (existing) {
        if (existing.state !== 1) return rpcError(-31008);
        if (now - ms(existing.createTime) > TX_TIMEOUT_MS) {
          await saveTx({ ...existing, state: -1, reason: 4, cancelTime: iso }, 1);
          return rpcError(-31008, "timeout");
        }
        return { result: txView(existing) };
      }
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
      if (!tx) return rpcError(-31003);
      if (tx.state === 2) return { result: txView(tx) };
      if (tx.state !== 1) return rpcError(-31008);
      if (now - ms(tx.createTime) > TX_TIMEOUT_MS) {
        await saveTx({ ...tx, state: -1, reason: 4, cancelTime: iso }, 1);
        return rpcError(-31008, "timeout");
      }
      const done = { ...tx, state: 2, performTime: iso };
      // Conditional on state 1: a repeated Perform cannot credit twice.
      try {
        if (!(await saveTx(done, 1, tx.amount / 100))) {
          const now = await findTx(id);
          return now?.state === 2 ? { result: txView(now) } : rpcError(-31008); // a Cancel won the race
        }
      } catch (err) {
        // The account was deleted after Create: refuse, so Payme gives the money back instead of retrying.
        if (err instanceof Error && err.message === WALLET_SPENT) return rpcError(-31008);
        throw err;
      }
      announceLater(done, 1);
      return { result: txView(done) };
    }

    case "CancelTransaction": {
      const tx = await findTx(id);
      if (!tx) return rpcError(-31003);
      if (tx.state < 0) return { result: txView(tx) };
      const reason = Number(params.reason) || null;
      if (tx.state === 1) {
        const cancelled = { ...tx, state: -1, reason, cancelTime: iso };
        if (!(await saveTx(cancelled, 1))) return { result: txView((await findTx(id)) ?? cancelled) };
        return { result: txView(cancelled) };
      }
      // Performed: take the money back only if it was not spent yet.
      const cancelled = { ...tx, state: -2, reason, cancelTime: iso };
      try {
        if (!(await saveTx(cancelled, 2, -tx.amount / 100))) return { result: txView((await findTx(id)) ?? cancelled) };
      } catch (err) {
        if (err instanceof Error && err.message === WALLET_SPENT) return rpcError(-31007);
        throw err;
      }
      announceLater(cancelled, -1);
      return { result: txView(cancelled) };
    }

    case "CheckTransaction": {
      const tx = await findTx(id);
      return tx ? { result: txView(tx) } : rpcError(-31003);
    }

    case "GetStatement": {
      const from = Number(params.from);
      const to = Number(params.to);
      if (!Number.isFinite(from) || !Number.isFinite(to)) return rpcError(-32600, "from/to");
      const { data } = await withDb<StoredWalletPaymeTx[]>(
        async () =>
          (
            await prisma.walletPaymeTx.findMany({
              where: { paymeTime: { gte: new Date(from), lte: new Date(to) } },
              orderBy: { paymeTime: "asc" },
              take: 1000,
            })
          ).map(fromRow),
        (db) => ({ result: (db.walletPaymeTxs ?? []).filter((t) => ms(t.paymeTime) >= from && ms(t.paymeTime) <= to) }),
      );
      return {
        result: {
          transactions: data.map((t) => ({ id: t.id, time: ms(t.paymeTime), amount: t.amount, account: { order_id: paymeAccount(t.userId) }, ...txView(t) })),
        },
      };
    }

    default:
      return rpcError(-32601, method);
  }
}
