import * as crypto from "crypto";

/**
 * Returns the gateway secret, or null when unset. Unset is only tolerated outside
 * production (demo mode); in production the webhook must reject every request.
 */
export function gatewaySecret(envName: "CLICK_SECRET_KEY" | "PAYME_SECRET_KEY"): {
  secret: string | null;
  demo: boolean;
} {
  const secret = process.env[envName]?.trim() || null;
  return { secret, demo: !secret && process.env.NODE_ENV !== "production" };
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}
