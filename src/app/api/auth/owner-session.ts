import { NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, signSessionToken } from "@/lib/auth";

export const OWNER_PASSWORD_MIN = 6;

/** JSON response that also signs the phone owner in (role USER). */
export async function ownerSessionResponse(
  user: { id: string; email: string; name: string },
  status: number
): Promise<NextResponse> {
  const token = await signSessionToken({
    userId: user.id,
    email: user.email,
    name: user.name,
    role: "USER",
    partnerStoreId: null,
  });
  const response = NextResponse.json({ user: { name: user.name } }, { status });
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  return response;
}
