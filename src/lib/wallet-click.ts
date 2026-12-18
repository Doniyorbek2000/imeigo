import crypto from "node:crypto";
import { prisma } from "./prisma";
import { withDb } from "./store";
import { announceWalletPayment } from "./telegram/events";
import { creditPromoDemo, creditPromoTx } from "./promo";
import { ledgerMoveDemo, ledgerMoveTx, TOPUP_MAX, TOPUP_MIN, WALLET_SPENT } from "./wallet";

/**
 * Wallet top-up through the Click SHOP API (https://docs.click.uz/click-api-request/): Click calls Prepare
 * (action=0), then Complete (action=1), both signed with md5 over the shared secret. merchant_trans_id is the
 * user id and amounts are in so'm. Live once CLICK_WALLET_SERVICE_ID, CLICK_WALLET_MERCHANT_ID and
 * CLICK_WALLET_SECRET_KEY are set (the service's own keys from merchant.click.uz). Apple Pay is offered on
 * Click's payment page itself once Click switches it on for the service: CLICK_WALLET_APPLE_PAY=on shows the mark.
 */

export interface StoredWalletClickTx {
  id: string; // click_trans_id
  userId: string;
  amount: number; // so'm
  state: number; // 0 prepared, 1 completed, -1 cancelled
  paydocId: string | null;
  errorCode: number | null;
  createTime: string;
  completeTime: string | null;
  cancelTime: string | null;
}

export const CLICK_STATE = { PREPARED: 0, COMPLETED: 1, CANCELLED: -1 } as const;

const NOTES: Record<number, string> = {
  0: "Success",
  [-1]: "SIGN CHECK FAILED!",
  [-2]: "Incorrect parameter amount",
  [-3]: "Action not found",
  [-4]: "Already paid",
  [-5]: "User does not exist",
  [-6]: "Transaction does not exist",
  [-7]: "Failed to update user",
  [-8]: "Error in request from click",
  [-9]: "Transaction cancelled",
};

const REQUIRED = ["click_trans_id", "service_id", "merchant_trans_id", "amount", "action", "sign_time", "sign_string"] as const;

const env = (key: string) => process.env[key]?.trim() ?? "";

export function isClickWalletConfigured(): boolean {
  return Boolean(env("CLICK_WALLET_SERVICE_ID") && env("CLICK_WALLET_MERCHANT_ID") && env("CLICK_WALLET_SECRET_KEY"));
}

export function isClickApplePayOn(): boolean {
  return process.env.CLICK_WALLET_APPLE_PAY === "on";
}

/** Click's payment page for topping up `amountSom`; Click sends the payer back to `returnUrl`. */
export function clickCheckoutUrl(userId: string, amountSom: number, returnUrl: string): string {
  const q = new URLSearchParams({
    service_id: env("CLICK_WALLET_SERVICE_ID"),
    merchant_id: env("CLICK_WALLET_MERCHANT_ID"),
    amount: String(amountSom),
    transaction_param: userId,
    return_url: returnUrl,
  });
  return `https://my.click.uz/services/pay?${q.toString()}`;
}

export type ClickFields = Record<string, string>;
export type ClickReply = Record<string, string | number | null>;

/** md5(click_trans_id + service_id + secret + merchant_trans_id [+ merchant_prepare_id on Complete] + amount + action + sign_time). */
export function clickSign(f: ClickFields, secret: string): string {
  const prepareId = f.action === "1" ? (f.merchant_prepare_id ?? "") : "";
  const raw = `${f.click_trans_id}${f.service_id}${secret}${f.merchant_trans_id}${prepareId}${f.amount}${f.action}${f.sign_time}`;
  return crypto.createHash("md5").update(raw).digest("hex");
}

function signMatches(f: ClickFields): boolean {
  const expected = Buffer.from(clickSign(f, env("CLICK_WALLET_SECRET_KEY")));
  const got = Buffer.from((f.sign_string ?? "").toLowerCase());
  return got.length === expected.length && crypto.timingSafeEqual(got, expected);
}

function fromRow(row: Omit<StoredWalletClickTx, "createTime" | "completeTime" | "cancelTime"> & { createTime: Date; completeTime: Date | null; cancelTime: Date | null }): StoredWalletClickTx {
  return {
    ...row,
    createTime: row.createTime.toISOString(),
    completeTime: row.completeTime?.toISOString() ?? null,
    cancelTime: row.cancelTime?.toISOString() ?? null,
  };
}

async function findTx(id: string): Promise<StoredWalletClickTx | null> {
  const { data } = await withDb<StoredWalletClickTx | null>(
    async () => {
      const row = await prisma.walletClickTx.findUnique({ where: { id } });
      return row ? fromRow(row) : null;
    },
    (db) => ({ result: (db.walletClickTxs ?? []).find((t) => t.id === id) ?? null }),
  );
  return data;
}

async function walletUserExists(userId: string): Promise<boolean> {
  const { data } = await withDb(
    async () => (await prisma.user.findUnique({ where: { id: userId }, select: { role: true } }))?.role ?? null,
    (db) => ({ result: db.users.find((u) => u.id === userId)?.role ?? null }),
  );
  return data !== null && data !== "ADMIN";
}

/** Inserts a prepared transaction; false when Click's id is already stored (a retried Prepare). */
async function insertTx(tx: StoredWalletClickTx): Promise<boolean> {
  const { data } = await withDb<boolean>(
    async () => {
      try {
        await prisma.walletClickTx.create({ data: { ...tx, createTime: new Date(tx.createTime), completeTime: null, cancelTime: null } });
        return true;
      } catch (err) {
        if ((err as { code?: string }).code === "P2002") return false;
        throw err;
      }
    },
    (db) => {
      const list = db.walletClickTxs ?? [];
      if (list.some((t) => t.id === tx.id)) return { result: false };
      db.walletClickTxs = [...list, tx];
      return { result: true, dirty: true };
    },
  );
  return data;
}

/** Moves a prepared transaction to `next`; on COMPLETED it credits the wallet in the same DB transaction. */
async function closeTx(tx: StoredWalletClickTx, next: StoredWalletClickTx): Promise<boolean> {
  const credit = next.state === CLICK_STATE.COMPLETED;
  const line = { userId: tx.userId, amount: tx.amount, kind: "TOPUP" as const, note: "Click orqali to'ldirildi", createdBy: "click" };
  const date = (iso: string | null) => (iso ? new Date(iso) : null);
  const { data } = await withDb<boolean>(
    async () =>
      prisma.$transaction(async (db) => {
        const changed = await db.walletClickTx.updateMany({
          where: { id: tx.id, state: CLICK_STATE.PREPARED },
          data: { state: next.state, errorCode: next.errorCode, completeTime: date(next.completeTime), cancelTime: date(next.cancelTime) },
        });
        if (changed.count !== 1) return false;
        if (credit) {
          await ledgerMoveTx(db, line);
          await creditPromoTx(db, tx.userId, tx.amount, "click");
        }
        return true;
      }),
    (db) => {
      const list = db.walletClickTxs ?? [];
      const idx = list.findIndex((t) => t.id === tx.id && t.state === CLICK_STATE.PREPARED);
      if (idx < 0) return { result: false };
      if (credit) {
        ledgerMoveDemo(db, line, `wtx_click_${tx.id}`);
        creditPromoDemo(db, tx.userId, tx.amount, "click");
      }
      db.walletClickTxs = list.map((t, i) => (i === idx ? next : t));
      return { result: true, dirty: true };
    },
  );
  return data;
}

export async function handleClickWallet(f: ClickFields, now = Date.now()): Promise<ClickReply> {
  const base = { click_trans_id: f.click_trans_id ?? null, merchant_trans_id: f.merchant_trans_id ?? null };
  const reply = (error: number, extra: ClickReply = {}): ClickReply => ({ ...base, ...extra, error, error_note: NOTES[error] });

  if (!isClickWalletConfigured() || REQUIRED.some((k) => !f[k])) return reply(-8);
  if (f.service_id !== env("CLICK_WALLET_SERVICE_ID") || !signMatches(f)) return reply(-1);
  if (!/^\d{1,19}$/.test(f.click_trans_id)) return reply(-8);
  const clickId = Number(f.click_trans_id);
  const amount = Number(f.amount);

  if (f.action === "0") {
    const existing = await findTx(f.click_trans_id);
    if (existing) {
      if (existing.state === CLICK_STATE.COMPLETED) return reply(-4);
      if (existing.state === CLICK_STATE.CANCELLED) return reply(-9);
      if (existing.userId !== f.merchant_trans_id || existing.amount !== amount) return reply(-2);
      return reply(0, { merchant_prepare_id: clickId });
    }
    if (!(await walletUserExists(f.merchant_trans_id))) return reply(-5);
    if (!Number.isInteger(amount) || amount < TOPUP_MIN || amount > TOPUP_MAX) return reply(-2);
    const tx: StoredWalletClickTx = {
      id: f.click_trans_id,
      userId: f.merchant_trans_id,
      amount,
      state: CLICK_STATE.PREPARED,
      paydocId: f.click_paydoc_id || null,
      errorCode: null,
      createTime: new Date(now).toISOString(),
      completeTime: null,
      cancelTime: null,
    };
    // A race with a retried Prepare lands here: answer from whatever was stored first.
    if (!(await insertTx(tx))) return handleClickWallet(f, now);
    return reply(0, { merchant_prepare_id: clickId });
  }

  if (f.action !== "1") return reply(-3);

  const tx = await findTx(f.click_trans_id);
  if (!tx || f.merchant_prepare_id !== tx.id || tx.userId !== f.merchant_trans_id) return reply(-6);
  if (tx.state === CLICK_STATE.COMPLETED) return reply(-4, { merchant_confirm_id: clickId });
  if (tx.state === CLICK_STATE.CANCELLED) return reply(-9);
  if (amount !== tx.amount) return reply(-2);

  const iso = new Date(now).toISOString();
  // Click reports a failed or cancelled payment (card declined, timeout…) with a negative error at Complete.
  const clickError = Number(f.error ?? 0);
  if (clickError < 0) {
    await closeTx(tx, { ...tx, state: CLICK_STATE.CANCELLED, errorCode: clickError, cancelTime: iso });
    return reply(-9);
  }

  try {
    if (!(await closeTx(tx, { ...tx, state: CLICK_STATE.COMPLETED, completeTime: iso }))) {
      // Closed in parallel by another Complete: report what it ended as.
      const now2 = await findTx(tx.id);
      return now2?.state === CLICK_STATE.COMPLETED ? reply(-4, { merchant_confirm_id: clickId }) : reply(-9);
    }
  } catch (err) {
    if (err instanceof Error && err.message === WALLET_SPENT) return reply(-7); // the account was deleted meanwhile
    throw err;
  }
  void announceWalletPayment(tx.userId, tx.amount, "Click", tx.paydocId ? `Click chek № ${tx.paydocId}` : `Click ${tx.id}`);
  return reply(0, { merchant_confirm_id: clickId });
}

/** Reads Click's callback body: Click posts application/x-www-form-urlencoded; JSON is accepted too. */
export async function readClickFields(req: Request): Promise<ClickFields> {
  const type = req.headers.get("content-type") ?? "";
  if (type.includes("application/json")) {
    const json = (await req.json()) as Record<string, unknown>;
    return Object.fromEntries(Object.entries(json ?? {}).map(([k, v]) => [k, v === null || v === undefined ? "" : String(v)]));
  }
  const params = new URLSearchParams(await req.text());
  return Object.fromEntries(params.entries());
}
