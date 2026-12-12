import { NextRequest, NextResponse } from "next/server";

// shortcut: in-memory sliding window, correct only for the single pm2 instance; move to Redis/DB if scaled out.
const hits = new Map<string, number[]>();
const MAX_KEYS = 50_000;

/** Returns true while `key` has made fewer than `limit` calls in the last `windowMs`. */
export function allow(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= limit) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > MAX_KEYS) hits.clear(); // crude memory guard against IP floods
  return true;
}

/** nginx sets x-real-ip; x-forwarded-for may be client-supplied, so only use its last hop. */
export function clientIp(request: NextRequest): string {
  const real = request.headers.get("x-real-ip")?.trim();
  if (real) return real;
  const fwd = request.headers.get("x-forwarded-for")?.split(",").pop()?.trim();
  return fwd || "unknown";
}

/** A 429 response, or null when the request may proceed. */
export function rateLimit(
  request: NextRequest,
  bucket: string,
  limit: number,
  windowMs: number
): NextResponse | null {
  if (allow(`${bucket}:${clientIp(request)}`, limit, windowMs)) return null;
  return NextResponse.json(
    { error: "Too many requests. Please wait a minute and try again." },
    { status: 429, headers: { "Retry-After": String(Math.ceil(windowMs / 1000)) } }
  );
}
