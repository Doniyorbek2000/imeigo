import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { type DemoDbShape, makeId, withDb } from "./store";
import { ledgerMoveDemo, ledgerMoveTx, TOPUP_MAX } from "./wallet";

/**
 * Promo codes ("promokod"): the admin makes a code, an account types it once in the wallet.
 * AMOUNT puts that many so'm in the wallet at once; PERCENT adds that share on top of the account's next
 * Payme / Click top-up (together with any running promotion).
 */

export type PromoCodeKind = "AMOUNT" | "PERCENT";
export type PromoCodeAudience = "ALL" | "USER" | "PARTNER";

export interface StoredPromoCode {
  code: string;
  kind: PromoCodeKind;
  value: number;
  audience: PromoCodeAudience;
  maxUses: number | null;
  usedCount: number;
  expiresAt: string | null;
  active: boolean;
  createdBy: string | null;
  createdAt: string;
}

export interface StoredPromoRedemption {
  id: string;
  code: string;
  userId: string;
  percent: number;
  appliedAt: string | null;
  createdAt: string;
}

export interface PromoCodeInput {
  code: string;
  kind: PromoCodeKind;
  value: number;
  audience: PromoCodeAudience;
  maxUses: number | null;
  expiresAt: string | null;
}

export type RedeemResult =
  | { ok: true; kind: PromoCodeKind; value: number }
  | { error: "NOT_FOUND" | "EXPIRED" | "USED_UP" | "ALREADY_USED" | "NOT_FOR_YOU" };

const CODE_RE = /^[A-Z0-9_-]{3,32}$/;
const KINDS: PromoCodeKind[] = ["AMOUNT", "PERCENT"];
const AUDIENCES: PromoCodeAudience[] = ["ALL", "USER", "PARTNER"];
const ALREADY = "PROMO_ALREADY_USED";
const USED_UP = "PROMO_USED_UP";

export const normalizeCode = (raw: unknown) => (typeof raw === "string" ? raw.trim().toUpperCase() : "");

/** Checks the admin's form; returns the clean input or the name of the bad field. */
export function parsePromoCodeInput(body: Record<string, unknown> | null): PromoCodeInput | { error: string } {
  const code = normalizeCode(body?.code);
  const kind = body?.kind as PromoCodeKind;
  const audience = (body?.audience ?? "ALL") as PromoCodeAudience;
  const value = Number(body?.value);
  const maxUses = body?.maxUses === null || body?.maxUses === undefined || body?.maxUses === "" ? null : Number(body.maxUses);
  const expires = typeof body?.expiresAt === "string" && body.expiresAt ? new Date(body.expiresAt) : null;
  if (!CODE_RE.test(code)) return { error: "BAD_CODE" };
  if (!KINDS.includes(kind)) return { error: "BAD_KIND" };
  if (!AUDIENCES.includes(audience)) return { error: "BAD_AUDIENCE" };
  const max = kind === "PERCENT" ? 100 : TOPUP_MAX;
  if (!Number.isInteger(value) || value < 1 || value > max) return { error: "BAD_VALUE" };
  if (maxUses !== null && (!Number.isInteger(maxUses) || maxUses < 1)) return { error: "BAD_MAX_USES" };
  if (expires && Number.isNaN(expires.getTime())) return { error: "BAD_EXPIRES" };
  return { code, kind, value, audience, maxUses, expiresAt: expires?.toISOString() ?? null };
}

const fromRow = (r: Prisma.PromoCodeGetPayload<object>): StoredPromoCode => ({
  ...r,
  kind: r.kind as PromoCodeKind,
  audience: r.audience as PromoCodeAudience,
  expiresAt: r.expiresAt?.toISOString() ?? null,
  createdAt: r.createdAt.toISOString(),
});

export async function listPromoCodes(): Promise<StoredPromoCode[]> {
  const { data } = await withDb(
    async () => (await prisma.promoCode.findMany({ orderBy: { createdAt: "desc" }, take: 200 })).map(fromRow),
    (db) => ({ result: [...(db.promoCodes ?? [])].reverse() }),
  );
  return data;
}

/** False when the code already exists. */
export async function createPromoCode(input: PromoCodeInput, adminName: string): Promise<boolean> {
  const { data } = await withDb(
    async () => {
      try {
        await prisma.promoCode.create({ data: { ...input, expiresAt: input.expiresAt ? new Date(input.expiresAt) : null, createdBy: adminName } });
        return true;
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") return false;
        throw err;
      }
    },
    (db) => {
      if ((db.promoCodes ?? []).some((c) => c.code === input.code)) return { result: false };
      const row: StoredPromoCode = { ...input, usedCount: 0, active: true, createdBy: adminName, createdAt: new Date().toISOString() };
      db.promoCodes = [...(db.promoCodes ?? []), row];
      return { result: true, dirty: true };
    },
  );
  return data;
}

export async function setPromoCodeActive(code: string, active: boolean): Promise<boolean> {
  const { data } = await withDb(
    async () => (await prisma.promoCode.updateMany({ where: { code }, data: { active } })).count === 1,
    (db) => {
      const list = db.promoCodes ?? [];
      if (!list.some((c) => c.code === code)) return { result: false };
      db.promoCodes = list.map((c) => (c.code === code ? { ...c, active } : c));
      return { result: true, dirty: true };
    },
  );
  return data;
}

/** Why this code cannot be used by this role right now, or null when it can. */
function refusal(c: StoredPromoCode | null, role: string, now: number): Exclude<RedeemResult, { ok: true }>["error"] | null {
  if (!c || !c.active) return "NOT_FOUND";
  if (c.expiresAt && new Date(c.expiresAt).getTime() < now) return "EXPIRED";
  if (c.maxUses !== null && c.usedCount >= c.maxUses) return "USED_UP";
  if (c.audience !== "ALL" && c.audience !== role) return "NOT_FOR_YOU";
  return null;
}

const note = (c: StoredPromoCode) => `Promokod ${c.code}`;

export async function redeemPromoCode(userId: string, role: string, rawCode: string, now = Date.now()): Promise<RedeemResult> {
  const code = normalizeCode(rawCode);
  if (!CODE_RE.test(code)) return { error: "NOT_FOUND" };
  const { data } = await withDb<RedeemResult>(
    async () => {
      try {
        return await prisma.$transaction(async (db) => {
          if (await db.promoRedemption.findUnique({ where: { code_userId: { code, userId } } })) return { error: "ALREADY_USED" as const };
          const row = await db.promoCode.findUnique({ where: { code } });
          const c = row && fromRow(row);
          const why = refusal(c, role, now);
          if (why || !c) return { error: why ?? "NOT_FOUND" };
          // The unique (code, userId) row is the once-per-account lock.
          await db.promoRedemption.create({ data: { code, userId, percent: c.kind === "PERCENT" ? c.value : 0 } });
          const taken = await db.promoCode.updateMany({ where: { code, ...(c.maxUses !== null ? { usedCount: { lt: c.maxUses } } : {}) }, data: { usedCount: { increment: 1 } } });
          if (taken.count !== 1) throw new Error(USED_UP);
          if (c.kind === "AMOUNT") await ledgerMoveTx(db, { userId, amount: c.value, kind: "BONUS", note: note(c), createdBy: "promo" });
          return { ok: true as const, kind: c.kind, value: c.value };
        });
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") return { error: "ALREADY_USED" };
        if (err instanceof Error && err.message === USED_UP) return { error: "USED_UP" };
        throw err;
      }
    },
    (db) => {
      if ((db.promoRedemptions ?? []).some((r) => r.code === code && r.userId === userId)) return { result: { error: "ALREADY_USED" } };
      const c = (db.promoCodes ?? []).find((p) => p.code === code) ?? null;
      const why = refusal(c, role, now);
      if (why || !c) return { result: { error: why ?? "NOT_FOUND" } };
      if (c.kind === "AMOUNT") ledgerMoveDemo(db, { userId, amount: c.value, kind: "BONUS", note: note(c), createdBy: "promo" });
      const redemption: StoredPromoRedemption = { id: makeId("prd"), code, userId, percent: c.kind === "PERCENT" ? c.value : 0, appliedAt: null, createdAt: new Date(now).toISOString() };
      db.promoRedemptions = [...(db.promoRedemptions ?? []), redemption];
      db.promoCodes = (db.promoCodes ?? []).map((p) => (p.code === code ? { ...p, usedCount: p.usedCount + 1 } : p));
      return { result: { ok: true, kind: c.kind, value: c.value }, dirty: true };
    },
  );
  return data;
}

/** Percent from a PERCENT code still waiting for a top-up (0 = none); read-only, for the wallet screen. */
export async function pendingCodePercent(userId: string): Promise<number> {
  const { data } = await withDb(
    async () => (await prisma.promoRedemption.findFirst({ where: { userId, appliedAt: null, percent: { gt: 0 } }, orderBy: { createdAt: "asc" } }))?.percent ?? 0,
    (db) => ({ result: (db.promoRedemptions ?? []).find((r) => r.userId === userId && !r.appliedAt && r.percent > 0)?.percent ?? 0 }),
  );
  return data;
}

/** Inside a top-up's DB transaction: uses up the oldest waiting PERCENT code and returns its percent. */
export async function takePendingPercentTx(db: Prisma.TransactionClient, userId: string): Promise<number> {
  const waiting = await db.promoRedemption.findFirst({ where: { userId, appliedAt: null, percent: { gt: 0 } }, orderBy: { createdAt: "asc" } });
  if (!waiting) return 0;
  // Conditional on appliedAt: two top-ups at once cannot both use the same code.
  const used = await db.promoRedemption.updateMany({ where: { id: waiting.id, appliedAt: null }, data: { appliedAt: new Date() } });
  return used.count === 1 ? waiting.percent : 0;
}

export function takePendingPercentDemo(db: DemoDbShape, userId: string): number {
  const list = db.promoRedemptions ?? [];
  const waiting = list.find((r) => r.userId === userId && !r.appliedAt && r.percent > 0);
  if (!waiting) return 0;
  const appliedAt = new Date().toISOString();
  db.promoRedemptions = list.map((r) => (r.id === waiting.id ? { ...r, appliedAt } : r));
  return waiting.percent;
}
