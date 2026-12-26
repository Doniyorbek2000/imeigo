import { SignJWT, jwtVerify } from "jose";
import type { NextRequest, NextResponse } from "next/server";
import type { UserRole } from "./store";

export const MDM_SESSION_COOKIE = "nasiyaguard_session";
const SESSION_MAX_AGE_S = 60 * 60 * 24 * 7;

export interface MdmSession {
  userId: string;
  email: string;
  role: UserRole;
  storeId: string | null;
}

function getSecret(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret && process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET must be set in production");
  }
  return new TextEncoder().encode(secret || "nasiyaguard-dev-only-secret");
}

/** Production super admins need a Telegram tap on top of the password (web app's admin approval); dev and tests do not. */
export function isSuperAdminApprovalRequired(): boolean {
  return process.env.NODE_ENV === "production";
}

/** Sign a JWT for the given session payload. `approved`: the super admin sign-in was confirmed in Telegram. */
export async function signMdmJwt(session: MdmSession, opts: { approved?: boolean } = {}): Promise<string> {
  return new SignJWT({ ...session, ...(opts.approved ? { tg2fa: true } : {}) })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getSecret());
}

/** Signs the session and sets it as the httpOnly cookie on the given response. */
export async function setMdmSessionCookie(res: NextResponse, session: MdmSession, opts: { approved?: boolean } = {}): Promise<NextResponse> {
  res.cookies.set(MDM_SESSION_COOKIE, await signMdmJwt(session, opts), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_S,
  });
  return res;
}

/** @deprecated Use signMdmJwt */
export const signMdmSession = signMdmJwt;

export async function verifyMdmJwt(token: string): Promise<MdmSession | null> {
  try {
    const { payload } = await jwtVerify(token, getSecret());
    if (
      typeof payload.userId !== "string" ||
      typeof payload.email !== "string" ||
      typeof payload.role !== "string"
    ) {
      return null;
    }
    // Ends every super admin session made with the password alone, including those from before Telegram approval.
    if (payload.role === "SUPER_ADMIN" && isSuperAdminApprovalRequired() && payload.tg2fa !== true) return null;
    return {
      userId: payload.userId,
      email: payload.email,
      role: payload.role as MdmSession["role"],
      storeId: typeof payload.storeId === "string" ? payload.storeId : null,
    };
  } catch {
    return null;
  }
}

/** Extract session from a NextRequest (API routes) */
export async function getMdmSession(req: NextRequest): Promise<MdmSession | null>;
/** Extract session from next/headers cookies (Server Components / Route Handlers without req) */
export async function getMdmSession(): Promise<MdmSession | null>;

export async function getMdmSession(req?: NextRequest): Promise<MdmSession | null> {
  let token: string | undefined;

  if (req) {
    token = req.cookies.get(MDM_SESSION_COOKIE)?.value;
  } else {
    // Server component path — dynamic import to avoid client bundle issues
    const { cookies } = await import("next/headers");
    const cookieStore = await cookies();
    token = cookieStore.get(MDM_SESSION_COOKIE)?.value;
  }

  if (!token) return null;
  return verifyMdmJwt(token);
}
