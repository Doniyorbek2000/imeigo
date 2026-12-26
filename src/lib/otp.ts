import { randomInt } from "node:crypto";
import bcrypt from "bcryptjs";
import { prisma } from "./prisma";
import { makeId, withDb } from "./store";

export type OtpPurpose = "REGISTER" | "RESET" | "LOST" | "STORE_REGISTER" | "TRANSFER" | "SIGN";

export const OTP_TTL_MS = 5 * 60 * 1000;
export const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
export const OTP_MAX_SENDS_PER_HOUR = 5; // each send is a paid SMS: caps SMS pumping per number
export const OTP_MAX_ATTEMPTS = 5;
// Per number and purpose, across all its codes: without it each new code (5/hour) gave 5 fresh guesses, ~6%/day at 4 digits.
export const OTP_MAX_ATTEMPTS_PER_DAY = 15;
// 4 digits to match the Eskiz-approved template ("...kodi: 0000"); the daily cap keeps guessing odds at 0.15%/day.
export const OTP_LENGTH = 4;
const OTP_PATTERN = new RegExp(`^\\d{${OTP_LENGTH}}$`);
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

export interface StoredOtp {
  id: string;
  phone: string;
  purpose: OtpPurpose;
  /** Binds the code to one action (TRANSFER: "<phoneId>:<buyerId>", SIGN: the contract id); null for sign-in codes. */
  context?: string | null;
  codeHash: string;
  attempts: number;
  expiresAt: string;
  consumedAt: string | null;
  createdAt: string;
}

export type IssueResult = { code: string } | { error: "CODE_COOLDOWN" | "CODE_LIMIT" };

/** Creates an OTP_LENGTH-digit code for the number, unless it was sent one too recently or too often. */
export async function issueOtp(phone12: string, purpose: OtpPurpose, now = Date.now(), context: string | null = null): Promise<IssueResult> {
  const code = String(randomInt(0, 10 ** OTP_LENGTH)).padStart(OTP_LENGTH, "0");
  const codeHash = await bcrypt.hash(code, 8);
  const hourAgo = new Date(now - HOUR_MS);
  // Rows live a day so verifyOtp can count a day of guesses; sending is still limited per hour.
  const dayAgo = new Date(now - DAY_MS);
  const { data } = await withDb<IssueResult>(
    async () => {
      await prisma.phoneOtp.deleteMany({ where: { phone: phone12, createdAt: { lt: dayAgo } } });
      const recent = await prisma.phoneOtp.findMany({
        where: { phone: phone12, createdAt: { gte: hourAgo } },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
      });
      const limited = sendLimit(recent.map((r) => r.createdAt.getTime()), now);
      if (limited) return { error: limited };
      await prisma.phoneOtp.create({
        data: { phone: phone12, purpose, context, codeHash, expiresAt: new Date(now + OTP_TTL_MS), createdAt: new Date(now) },
      });
      return { code };
    },
    (db) => {
      const kept = (db.otps ?? []).filter((o) => o.phone !== phone12 || Date.parse(o.createdAt) >= dayAgo.getTime());
      const recent = kept
        .filter((o) => o.phone === phone12 && Date.parse(o.createdAt) >= hourAgo.getTime())
        .map((o) => Date.parse(o.createdAt));
      const limited = sendLimit(recent.sort((a, b) => b - a), now);
      if (limited) {
        db.otps = kept;
        return { result: { error: limited }, dirty: true };
      }
      db.otps = [
        ...kept,
        {
          id: makeId("otp"),
          phone: phone12,
          purpose,
          context,
          codeHash,
          attempts: 0,
          expiresAt: new Date(now + OTP_TTL_MS).toISOString(),
          consumedAt: null,
          createdAt: new Date(now).toISOString(),
        },
      ];
      return { result: { code }, dirty: true };
    }
  );
  return data;
}

/** `sentAt` newest first. */
function sendLimit(sentAt: number[], now: number): "CODE_COOLDOWN" | "CODE_LIMIT" | null {
  if (sentAt.length && now - sentAt[0] < OTP_RESEND_COOLDOWN_MS) return "CODE_COOLDOWN";
  return sentAt.length >= OTP_MAX_SENDS_PER_HOUR ? "CODE_LIMIT" : null;
}

/**
 * Checks the newest live code for the number. A wrong guess burns one of OTP_MAX_ATTEMPTS;
 * a right one is consumed, so each code works once. With `context`, only a code issued for that same context counts.
 */
export async function verifyOtp(phone12: string, purpose: OtpPurpose, code: string, now = Date.now(), context: string | null = null): Promise<boolean> {
  if (!OTP_PATTERN.test(code)) return false;
  const dayAgo = new Date(now - DAY_MS);
  const { data: found } = await withDb<{ otp: StoredOtp | null; attemptsToday: number }>(
    async () => {
      const [row, sum] = await Promise.all([
        prisma.phoneOtp.findFirst({
          where: { phone: phone12, purpose, ...(context ? { context } : {}), consumedAt: null, expiresAt: { gt: new Date(now) } },
          orderBy: { createdAt: "desc" },
        }),
        prisma.phoneOtp.aggregate({
          _sum: { attempts: true },
          where: { phone: phone12, purpose, createdAt: { gte: dayAgo } },
        }),
      ]);
      const otp = row
        ? {
            ...row,
            purpose: row.purpose as OtpPurpose,
            expiresAt: row.expiresAt.toISOString(),
            consumedAt: null,
            createdAt: row.createdAt.toISOString(),
          }
        : null;
      return { otp, attemptsToday: sum._sum.attempts ?? 0 };
    },
    (db) => {
      const mine = (db.otps ?? []).filter((o) => o.phone === phone12 && o.purpose === purpose);
      return {
        result: {
          otp:
            mine
              .filter((o) => (!context || o.context === context) && !o.consumedAt && Date.parse(o.expiresAt) > now)
              .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0] ?? null,
          attemptsToday: mine
            .filter((o) => Date.parse(o.createdAt) >= dayAgo.getTime())
            .reduce((n, o) => n + o.attempts, 0),
        },
      };
    }
  );
  const { otp, attemptsToday } = found;
  if (!otp || otp.attempts >= OTP_MAX_ATTEMPTS || attemptsToday >= OTP_MAX_ATTEMPTS_PER_DAY) return false;

  // Spend the attempt before comparing: parallel guesses each need their own slot, so the cap can't be raced.
  if (!(await updateOtp(otp.id, { attempts: { increment: 1 } }, (o) => ({ ...o, attempts: o.attempts + 1 })))) return false;
  if (!(await bcrypt.compare(code, otp.codeHash))) return false;
  // Conditional update: of two parallel requests with the right code, only one consumes it.
  return updateOtp(otp.id, { consumedAt: new Date(now) }, (o) =>
    o.consumedAt ? null : { ...o, consumedAt: new Date(now).toISOString() }
  );
}

async function updateOtp(
  id: string,
  data: { attempts: { increment: number } } | { consumedAt: Date },
  demo: (o: StoredOtp) => StoredOtp | null
): Promise<boolean> {
  const { data: updated } = await withDb<boolean>(
    async () =>
      (await prisma.phoneOtp.updateMany({
        where: { id, consumedAt: null, ...("attempts" in data ? { attempts: { lt: OTP_MAX_ATTEMPTS } } : {}) },
        data,
      })).count === 1,
    (db) => {
      const idx = (db.otps ?? []).findIndex((o) => o.id === id);
      const current = idx >= 0 && db.otps ? db.otps[idx] : null;
      if (!current || current.consumedAt || ("attempts" in data && current.attempts >= OTP_MAX_ATTEMPTS)) return { result: false };
      const next = demo(current);
      if (!next || !db.otps) return { result: false };
      db.otps[idx] = next;
      return { result: true, dirty: true };
    }
  );
  return updated;
}
