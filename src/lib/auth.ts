import { createHash } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { getUserPasswordHash } from "./store";

export const SESSION_COOKIE_NAME = "imei_uz_session";

export interface SessionPayload {
  userId: string;
  email: string;
  name: string;
  role: "USER" | "PARTNER" | "ADMIN";
  partnerStoreId?: string | null;
}

function getAuthSecret(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret && process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET must be set in production");
  }
  return new TextEncoder().encode(secret || "imei-uz-dev-only-secret");
}

/** Short fingerprint of the password hash: a new password (or a deleted account) ends every older session. */
function passwordStamp(hash: string): string {
  return createHash("sha256").update(hash).digest("base64url").slice(0, 16);
}

export async function signSessionToken(payload: SessionPayload): Promise<string> {
  const hash = await getUserPasswordHash(payload.userId);
  return new SignJWT({ ...payload, pv: hash ? passwordStamp(hash) : "" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getAuthSecret());
}

export async function verifySessionToken(
  token: string
): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getAuthSecret());
    if (
      typeof payload.userId !== "string" ||
      typeof payload.email !== "string" ||
      typeof payload.role !== "string"
    ) {
      return null;
    }
    const hash = await getUserPasswordHash(payload.userId);
    if (!hash) return null;
    // shortcut: tokens signed before the stamp existed (no "pv") stay valid until they expire (7 days, from 2026-12-15).
    if (typeof payload.pv === "string" && payload.pv !== passwordStamp(hash)) return null;
    return {
      userId: payload.userId,
      email: payload.email,
      name: typeof payload.name === "string" ? payload.name : payload.email,
      role: payload.role as SessionPayload["role"],
      partnerStoreId:
        typeof payload.partnerStoreId === "string"
          ? payload.partnerStoreId
          : null,
    };
  } catch {
    return null;
  }
}

export async function getCurrentSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}
