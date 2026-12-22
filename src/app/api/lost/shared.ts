import { SignJWT, jwtVerify } from "jose";
import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { phonesForProof, verifiedStore, type LostActor, type LostProof } from "@/lib/lost-verified";
import { viewForNumber } from "@/lib/phone-status";
import type { StoredPartnerStore } from "@/lib/store";

/** Proof that a number's SMS code was typed back: a short-lived signed cookie scoped to /api/lost. */
export const LOST_COOKIE = "imei_lost";
const LOST_TTL_S = 15 * 60;

function secret(): Uint8Array {
  const value = process.env.AUTH_SECRET;
  if (!value && process.env.NODE_ENV === "production") throw new Error("AUTH_SECRET must be set in production");
  return new TextEncoder().encode(`${value || "imei-uz-dev-only-secret"}:lost`);
}

export async function signLostProof({ phone12, target }: LostProof, by: LostActor, storeId: string | null): Promise<string> {
  return new SignJWT({ phone12, target, by, storeId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${LOST_TTL_S}s`)
    .sign(secret());
}

export async function readLostProof(token: string | undefined): Promise<(LostProof & { by: LostActor; storeId: string | null }) | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    if (typeof payload.phone12 !== "string" || typeof payload.target !== "string" || (payload.by !== "self" && payload.by !== "store")) return null;
    return { phone12: payload.phone12, target: payload.target, by: payload.by, storeId: typeof payload.storeId === "string" ? payload.storeId : null };
  } catch {
    return null;
  }
}

export function setLostCookie(res: NextResponse, token: string): NextResponse {
  res.cookies.set(LOST_COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/api/lost", maxAge: LOST_TTL_S });
  return res;
}

/** Store mode needs a signed-in, verified store; returns it, or an error response. */
export async function storeForMode(by: LostActor): Promise<StoredPartnerStore | null | NextResponse> {
  if (by === "self") return null;
  const session = await getCurrentSession();
  const store = session?.role === "PARTNER" ? await verifiedStore(session.partnerStoreId) : null;
  return store ?? NextResponse.json({ error: "STORE_ONLY" }, { status: 403 });
}

/** What the page shows for each linked phone: no owner contact details. */
export async function phonesView(proof: LostProof) {
  return (await phonesForProof(proof)).map((phone) => viewForNumber(phone, proof.phone12)).map((p) => ({
    id: p.id,
    name: p.label || [p.brand, p.model].filter(Boolean).join(" ") || (p.imei ? null : p.holderName) || null,
    imei: p.imei,
    holderName: p.holderName ?? null,
    open: p.reportState === "PENDING" || p.reportState === "PUBLISHED",
    pending: p.reportState === "PENDING",
    status: p.reportStatus,
  }));
}
