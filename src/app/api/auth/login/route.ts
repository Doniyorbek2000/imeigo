import { NextRequest, NextResponse } from "next/server";
import { authenticateUser } from "@/lib/store";
import { SESSION_COOKIE_NAME, signSessionToken } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { normalizeUzPhone, ownerKeyByEmail, ownerLoginKey } from "@/lib/owner";

export async function POST(request: NextRequest) {
  const limited = rateLimit(request, "login", 10, 10 * 60 * 1000);
  if (limited) return limited;
  try {
    const body = await request.json();
    // Owners ("Mening telefonlarim") sign in by phone or by the email they added; stores and admins by email.
    const phone12 = typeof body?.phone === "string" ? normalizeUzPhone(body.phone) : null;
    const rawEmail = typeof body?.email === "string" ? body.email : "";
    const ownerKey = rawEmail ? await ownerKeyByEmail(rawEmail.trim().toLowerCase()) : null;
    const email = ownerKey ?? (rawEmail || (phone12 ? ownerLoginKey(phone12) : ""));
    const password = typeof body?.password === "string" ? body.password : "";

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 }
      );
    }

    const { data: auth } = await authenticateUser(email, password);
    if (!auth) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    const token = await signSessionToken({
      userId: auth.user.id,
      email: auth.user.email,
      name: auth.user.name,
      role: auth.user.role,
      partnerStoreId: auth.partnerStore?.id ?? null,
    });

    const response = NextResponse.json({
      user: auth.user,
      partnerStore: auth.partnerStore,
    });

    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });

    return response;
  } catch {
    return NextResponse.json({ error: "Login failed." }, { status: 400 });
  }
}
