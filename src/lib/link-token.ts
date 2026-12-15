import crypto from "crypto";

/** Telegram deep-link tokens: 128-bit random + "_" + base36 creation time, so they expire without a DB column. */
export const LINK_TOKEN_TTL_MS = 30 * 60 * 1000;

export function newLinkToken(now = Date.now()): string {
  return `${crypto.randomBytes(16).toString("base64url")}_${now.toString(36)}`;
}

/** Well-formed and younger than the TTL. Tokens made before the time suffix existed count as expired. */
export function isLinkTokenFresh(token: string, now = Date.now()): boolean {
  if (!/^[\w-]{16,64}$/.test(token)) return false;
  const created = parseInt(token.slice(token.lastIndexOf("_") + 1), 36);
  return Number.isFinite(created) && created <= now && now - created < LINK_TOKEN_TTL_MS;
}
