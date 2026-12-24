import { createSign } from "node:crypto";
import { prisma } from "./prisma";
import { withDb } from "./store";

/**
 * Phone pushes for the store app through Firebase Cloud Messaging (HTTP v1). The server key comes from
 * FIREBASE_SERVICE_ACCOUNT_B64: the service-account JSON from the Firebase console, base64-encoded so the
 * private key's newlines survive .env quoting. Without it pushes are off and nothing else changes.
 */

interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

const FCM_SCOPE = "https://www.googleapis.com/auth/firebase.messaging";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REQUEST_TIMEOUT_MS = 5000;
const MAX_BODY_CHARS = 500;
/** The Android channel the app creates (PushRegister): high importance, so a push pops up on screen. */
export const PUSH_CHANNEL_ID = "imego";

export function serviceAccount(): ServiceAccount | null {
  const b64 = process.env.FIREBASE_SERVICE_ACCOUNT_B64;
  if (!b64) return null;
  try {
    const sa = JSON.parse(Buffer.from(b64, "base64").toString("utf8")) as Partial<ServiceAccount>;
    return sa.project_id && sa.client_email && sa.private_key ? (sa as ServiceAccount) : null;
  } catch {
    console.error("[push] FIREBASE_SERVICE_ACCOUNT_B64 is not base64 JSON");
    return null;
  }
}

const b64url = (value: string) => Buffer.from(value).toString("base64url");

/** A Google OAuth assertion signed with the service account's key (RFC 7523). */
export function signedAssertion(sa: ServiceAccount, nowSec: number): string {
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(JSON.stringify({ iss: sa.client_email, scope: FCM_SCOPE, aud: TOKEN_URL, iat: nowSec, exp: nowSec + 3600 }));
  const signature = createSign("RSA-SHA256").update(`${header}.${claims}`).sign(sa.private_key, "base64url");
  return `${header}.${claims}.${signature}`;
}

let cachedAccess: { token: string; expiresAt: number } | null = null;

async function accessToken(sa: ServiceAccount): Promise<string | null> {
  if (cachedAccess && cachedAccess.expiresAt > Date.now()) return cachedAccess.token;
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: signedAssertion(sa, Math.floor(Date.now() / 1000)),
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!res.ok) {
    console.error("[push] Google token request failed", res.status, await res.text().catch(() => ""));
    return null;
  }
  const json = (await res.json()) as { access_token: string; expires_in: number };
  // Renew a minute early so a send never races the expiry.
  cachedAccess = { token: json.access_token, expiresAt: Date.now() + (json.expires_in - 60) * 1000 };
  return json.access_token;
}

/** Test hook: forget the cached Google access token. */
export function resetPushAuth(): void {
  cachedAccess = null;
}

/** FCM says the app was uninstalled or the token is stale: the token will never work again. */
function isDeadToken(status: number, body: string): boolean {
  return status === 404 || body.includes("UNREGISTERED");
}

/** Sends one push per token. Returns the tokens FCM rejected for good, for the caller to delete. */
export async function sendPushes(tokens: string[], text: string): Promise<string[]> {
  const sa = serviceAccount();
  if (!sa || tokens.length === 0) return [];
  const access = await accessToken(sa);
  if (!access) return [];
  const body = text.length > MAX_BODY_CHARS ? `${text.slice(0, MAX_BODY_CHARS - 1)}…` : text;
  const url = `https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`;
  const dead = await Promise.all(
    tokens.map(async (token) => {
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { Authorization: `Bearer ${access}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            message: {
              token,
              notification: { title: "IMEGO", body },
              android: { priority: "high", notification: { channel_id: PUSH_CHANNEL_ID, icon: "ic_stat_imego", color: "#0d9488" } },
            },
          }),
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
        if (res.ok) return null;
        const detail = await res.text().catch(() => "");
        if (isDeadToken(res.status, detail)) return token;
        console.error("[push] FCM send failed", res.status, detail.slice(0, 300));
      } catch (err) {
        console.error("[push] FCM send failed", err instanceof Error ? err.message : err);
      }
      return null;
    }),
  );
  return dead.filter((t): t is string => t !== null);
}

/** Pushes the text to every phone the user is signed in on. Never throws: a push is a courtesy copy. */
export async function pushToUser(userId: string, text: string): Promise<void> {
  if (!serviceAccount()) return;
  try {
    const { data: tokens } = await withDb(
      async () => (await prisma.pushToken.findMany({ where: { userId }, select: { token: true } })).map((t) => t.token),
      () => ({ result: [] as string[] }), // demo mode has no store app
    );
    const dead = await sendPushes(tokens, text);
    if (dead.length > 0) await prisma.pushToken.deleteMany({ where: { token: { in: dead } } });
  } catch (err) {
    console.error("[push] user", err instanceof Error ? err.message : err);
  }
}

/** The app on this phone now belongs to this user (a token moves when someone else signs in on it). */
export async function savePushToken(userId: string, token: string, platform: string): Promise<void> {
  await withDb(
    () => prisma.pushToken.upsert({ where: { token }, create: { token, userId, platform }, update: { userId, platform } }),
    () => ({ result: null }),
  );
}

/** Sign-out: this phone stops getting the user's pushes. */
export async function deletePushToken(userId: string, token: string): Promise<void> {
  await withDb(
    () => prisma.pushToken.deleteMany({ where: { token, userId } }),
    () => ({ result: null }),
  );
}
