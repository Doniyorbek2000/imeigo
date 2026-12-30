import { prisma } from "./prisma";
import { lockImeis } from "./owner";
import { withDb } from "./store";
import { ledgerMoveDemo, ledgerMoveTx, recordPrice, walletOwner, WALLET_SPENT } from "./wallet";

/**
 * A phone leaving a store's stock (NasiyaGuard /shop) is paid from the store owner's wallet; putting it in is free.
 * `ref` names what was paid for, so a repeated request neither charges twice nor gives the money back twice.
 */

export type FeeResult = { charged: number } | { error: "NO_ACCOUNT" } | { error: "INSUFFICIENT_FUNDS"; price: number; balance: number };

export async function chargeStockFee(userId: string, ref: string, note: string): Promise<FeeResult> {
  const account = await walletOwner(userId);
  if (!account) return { error: "NO_ACCOUNT" };
  const price = recordPrice(account.role);
  if (price === 0) return { charged: 0 };
  const line = { userId, amount: -price, kind: "CHARGE" as const, note, createdBy: null, ref };
  try {
    const { data } = await withDb<{ charged: number } | { spent: true }>(
      async () => {
        try {
          return await prisma.$transaction(async (tx) => {
            await lockImeis(tx, [ref]);
            const paid = await tx.walletTxn.findFirst({ where: { ref, kind: "CHARGE" } });
            if (paid) return { charged: -paid.amount };
            await ledgerMoveTx(tx, line);
            return { charged: price };
          });
        } catch (err) {
          // Caught here: withDb would take it for a dead database.
          if (err instanceof Error && err.message === WALLET_SPENT) return { spent: true as const };
          throw err;
        }
      },
      (db) => {
        const paid = (db.walletTxns ?? []).find((t) => t.ref === ref && t.kind === "CHARGE");
        if (paid) return { result: { charged: -paid.amount } };
        ledgerMoveDemo(db, line);
        return { result: { charged: price }, dirty: true };
      }
    );
    if ("charged" in data) return data;
  } catch (err) {
    if (!(err instanceof Error && err.message === WALLET_SPENT)) throw err;
  }
  return { error: "INSUFFICIENT_FUNDS", price, balance: (await walletOwner(userId))?.balance ?? 0 };
}

/** Gives back what was charged for `ref`; 0 when nothing was, or it was given back before. */
export async function refundStockFee(userId: string, ref: string): Promise<number> {
  const back = (amount: number, note: string | null) => ({ userId, amount: -amount, kind: "REFUND" as const, note: `Qaytarildi: ${note ?? ""}`, createdBy: null, ref });
  const { data } = await withDb<number>(
    async () =>
      prisma.$transaction(async (tx) => {
        await lockImeis(tx, [ref]);
        const rows = await tx.walletTxn.findMany({ where: { ref, userId } });
        const paid = rows.find((t) => t.kind === "CHARGE");
        if (!paid || rows.some((t) => t.kind === "REFUND")) return 0;
        await ledgerMoveTx(tx, back(paid.amount, paid.note));
        return -paid.amount;
      }),
    (db) => {
      const rows = (db.walletTxns ?? []).filter((t) => t.ref === ref && t.userId === userId);
      const paid = rows.find((t) => t.kind === "CHARGE");
      if (!paid || rows.some((t) => t.kind === "REFUND")) return { result: 0 };
      ledgerMoveDemo(db, back(paid.amount, paid.note));
      return { result: -paid.amount, dirty: true };
    }
  );
  return data;
}
