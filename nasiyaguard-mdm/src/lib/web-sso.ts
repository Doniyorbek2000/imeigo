/**
 * One store account for both apps: a partner store signed in on the IMEI web app opens this MDM panel
 * without a second password. The web app signs a short-lived token with the shared MDM_BOT_SECRET;
 * this module checks it and finds, links or creates the store's MDM login.
 */
import * as crypto from "crypto";
import { prisma } from "./prisma";
import { createStoreWithAdmin, updateStore, withDb, writeDemoDb, type StoredUser } from "./store";
import { generateStorePassword } from "./new-store";
import type { MdmSession } from "./auth";

export interface WebSsoPayload {
  /** IMEI web User.id of the partner store owner. */
  sub: string;
  email: string;
  storeName: string;
  ownerName: string;
  phone: string;
  city: string;
  /** The web admin verified the store: the MDM store gets the same state on every sign-in. */
  verified: boolean;
  /** Expiry, unix seconds. */
  exp: number;
}

const MAX_TOKEN_LENGTH = 4096;

function sign(payloadB64: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(payloadB64).digest("base64url");
}

/** Token = base64url(JSON payload) + "." + base64url(HMAC-SHA256). Null when forged, malformed or expired. */
export function verifyWebSsoToken(token: string, secret: string, nowS = Math.floor(Date.now() / 1000)): WebSsoPayload | null {
  if (!secret || !token || token.length > MAX_TOKEN_LENGTH) return null;
  const [payloadB64, sig, extra] = token.split(".");
  if (!payloadB64 || !sig || extra !== undefined) return null;
  const expected = Buffer.from(sign(payloadB64, secret));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) return null;
  let p: Partial<WebSsoPayload>;
  try {
    p = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  const isText = (v: unknown, max: number) => typeof v === "string" && v.length > 0 && v.length <= max;
  if (!isText(p.sub, 64) || !isText(p.email, 120) || !isText(p.storeName, 120)) return null;
  if (typeof p.exp !== "number" || p.exp < nowS) return null;
  return {
    sub: p.sub!,
    email: p.email!.toLowerCase(),
    storeName: p.storeName!,
    ownerName: typeof p.ownerName === "string" && p.ownerName ? p.ownerName.slice(0, 80) : p.storeName!,
    phone: typeof p.phone === "string" ? p.phone.slice(0, 32) : "",
    city: typeof p.city === "string" && p.city ? p.city.slice(0, 80) : "Toshkent",
    verified: p.verified === true,
    exp: p.exp,
  };
}

/** Test helper and the web app's contract in one place. */
export function signWebSsoToken(payload: WebSsoPayload, secret: string): string {
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${payloadB64}.${sign(payloadB64, secret)}`;
}

// shortcut: replay guard lives in process memory (one pm2 instance); move it to the DB if MDM ever runs clustered.
const usedTokens = new Map<string, number>();
/** True the first time a token is seen; a copied URL can't be replayed within its short lifetime. */
export function claimTokenOnce(token: string, exp: number, nowS = Math.floor(Date.now() / 1000)): boolean {
  for (const [k, e] of usedTokens) if (e < nowS) usedTokens.delete(k);
  if (usedTokens.has(token)) return false;
  usedTokens.set(token, exp);
  return true;
}

type UserRow = Pick<StoredUser, "id" | "email" | "role" | "storeId" | "webUserId">;

async function findUser(where: { webUserId: string } | { email: string }): Promise<UserRow | null> {
  return withDb<UserRow | null>(
    async () => {
      const u = "email" in where
        ? await prisma.user.findUnique({ where: { email: where.email } })
        : await prisma.user.findFirst({ where: { webUserId: where.webUserId } });
      return u ? { id: u.id, email: u.email, role: u.role, storeId: u.storeId, webUserId: u.webUserId } : null;
    },
    (db) =>
      db.users.find((u) => ("email" in where ? u.email.toLowerCase() === where.email : u.webUserId === where.webUserId)) ?? null,
  );
}

async function linkWebUser(userId: string, webUserId: string): Promise<void> {
  await withDb(
    async () => {
      await prisma.user.update({ where: { id: userId }, data: { webUserId } });
    },
    (db) => {
      writeDemoDb({ ...db, users: db.users.map((u) => (u.id === userId ? { ...u, webUserId } : u)) });
    },
  );
}

export type SsoResult = { ok: true; session: MdmSession } | { ok: false; code: "LOGIN_TO_LINK" | "NOT_A_STORE" };

function toSession(u: UserRow): MdmSession {
  return { userId: u.id, email: u.email, role: u.role, storeId: u.storeId };
}

/**
 * Linked login → sign in (store verification follows the web admin's decision).
 * An unlinked MDM login with the same email is linked only while its owner is signed in here,
 * so a web sign-up with someone else's email can never take over their MDM store.
 */
export async function signInFromWeb(p: WebSsoPayload, current: MdmSession | null): Promise<SsoResult> {
  let user = await findUser({ webUserId: p.sub });
  if (!user) {
    const byEmail = await findUser({ email: p.email });
    if (byEmail) {
      if (byEmail.role !== "STORE_ADMIN") return { ok: false, code: "NOT_A_STORE" };
      if (current?.userId !== byEmail.id) return { ok: false, code: "LOGIN_TO_LINK" };
      await linkWebUser(byEmail.id, p.sub);
      user = { ...byEmail, webUserId: p.sub };
    } else {
      const created = await createStoreWithAdmin(
        {
          name: p.storeName,
          ownerName: p.ownerName,
          phone: p.phone,
          city: p.city,
          licenseCredits: 0,
          email: p.email,
          // Never shown: this login is reached through the web account.
          password: generateStorePassword(),
        },
        { isVerified: p.verified },
      );
      if (!created.ok) return { ok: false, code: "LOGIN_TO_LINK" };
      await linkWebUser(created.userId, p.sub);
      return { ok: true, session: { userId: created.userId, email: created.email, role: "STORE_ADMIN", storeId: created.store.id } };
    }
  }
  if (user.role !== "STORE_ADMIN" || !user.storeId) return { ok: false, code: "NOT_A_STORE" };
  await updateStore(user.storeId, { isVerified: p.verified });
  return { ok: true, session: toSession(user) };
}
