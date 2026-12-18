import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { type DemoDbShape, withDb } from "./store";
import { pendingCodePercent, takePendingPercentDemo, takePendingPercentTx } from "./promo-code";
import { ledgerMoveDemo, ledgerMoveTx } from "./wallet";

/**
 * Top-up promotion ("aksiya"): the admin sets a percent per audience, and every Payme / Click top-up gets
 * that share on top, credited in the same DB transaction as the payment. 50% on 10 000 so'm = +5 000.
 */

export type PromoAudience = "USER" | "PARTNER";
export type Promos = Record<PromoAudience, number>;

export const PROMO_AUDIENCES: PromoAudience[] = ["USER", "PARTNER"];
export const PROMO_MAX = 100;
const NONE: Promos = { USER: 0, PARTNER: 0 };

export const bonusFor = (amount: number, percent: number) => Math.floor((amount * percent) / 100);
const audienceOf = (role: string): PromoAudience | null => (role === "USER" || role === "PARTNER" ? role : null);
const note = (percent: number) => `Aksiya bonusi +${percent}%`;

/** What the wallet screen shows: the running promotion for this role and a waiting promo-code percent. */
export async function promoForAccount(userId: string, role: string): Promise<{ percent: number; codePercent: number }> {
  const audience = audienceOf(role);
  if (!audience) return { percent: 0, codePercent: 0 };
  const [promos, codePercent] = await Promise.all([getPromos(), pendingCodePercent(userId)]);
  return { percent: promos[audience], codePercent };
}

export async function getPromos(): Promise<Promos> {
  const { data } = await withDb(
    async () => {
      const rows = await prisma.promo.findMany();
      return { ...NONE, ...Object.fromEntries(rows.map((r) => [r.audience, r.percent])) } as Promos;
    },
    (db) => ({ result: { ...NONE, ...db.promos } }),
  );
  return data;
}

export async function setPromo(audience: PromoAudience, percent: number, adminName: string): Promise<boolean> {
  if (!PROMO_AUDIENCES.includes(audience) || !Number.isInteger(percent) || percent < 0 || percent > PROMO_MAX) return false;
  await withDb(
    async () => {
      await prisma.promo.upsert({ where: { audience }, create: { audience, percent, updatedBy: adminName }, update: { percent, updatedBy: adminName } });
    },
    (db) => {
      db.promos = { ...db.promos, [audience]: percent };
      return { result: undefined, dirty: true };
    },
  );
  return true;
}

/**
 * Inside the top-up's DB transaction: credits the running promotion for the account's role plus a waiting
 * PERCENT promo code (used up here). Returns the bonus (0 = none).
 */
export async function creditPromoTx(db: Prisma.TransactionClient, userId: string, amount: number, createdBy: string): Promise<number> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { role: true } });
  const audience = user && audienceOf(user.role);
  if (!audience) return 0;
  const running = (await db.promo.findUnique({ where: { audience } }))?.percent ?? 0;
  const percent = running + (await takePendingPercentTx(db, userId));
  const bonus = bonusFor(amount, percent);
  if (bonus > 0) await ledgerMoveTx(db, { userId, amount: bonus, kind: "BONUS", note: note(percent), createdBy });
  return bonus;
}

/** Same as creditPromoTx for the local JSON DB. */
export function creditPromoDemo(db: DemoDbShape, userId: string, amount: number, createdBy: string): number {
  const audience = audienceOf(db.users.find((u) => u.id === userId)?.role ?? "");
  if (!audience) return 0;
  const percent = (db.promos?.[audience] ?? 0) + takePendingPercentDemo(db, userId);
  const bonus = bonusFor(amount, percent);
  if (bonus > 0) ledgerMoveDemo(db, { userId, amount: bonus, kind: "BONUS", note: note(percent), createdBy });
  return bonus;
}
