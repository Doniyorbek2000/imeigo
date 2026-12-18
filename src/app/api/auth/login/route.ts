import { NextRequest, NextResponse } from "next/server";
import { authenticateUser } from "@/lib/store";
import { isAdminApprovalRequired, signSessionToken, withSessionCookie, type SessionPayload } from "@/lib/auth";
import { requestAdminApproval } from "@/lib/admin-approval";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { normalizeUzPhone, ownerKeyByEmail, ownerLoginKey, storeLoginKey } from "@/lib/owner";

export async function POST(request: NextRequest) {
  const limited = rateLimit(request, "login", 10, 10 * 60 * 1000);
  if (limited) return limited;
  try {
    const body = await request.json();
    // Owners ("Mening telefonlarim") sign in by phone or by the email they added; stores and admins by email.
    const phone12 = typeof body?.phone === "string" ? normalizeUzPhone(body.phone) : null;
    // Stores registered since 2026-12-15 sign in by their phone ("shop:" key); older stores keep their email.
    const storePhone12 = typeof body?.storePhone === "string" ? normalizeUzPhone(body.storePhone) : null;
    const rawEmail = typeof body?.email === "string" ? body.email : "";
    const ownerKey = rawEmail ? await ownerKeyByEmail(rawEmail.trim().toLowerCase()) : null;
    // One number can hold an owner ("tel:") and a store ("shop:") account, and people use whichever form is open:
    // a number typed on either form tries both, the form's own kind first.
    const keys = ownerKey
      ? [ownerKey]
      : rawEmail
        ? [rawEmail]
        : storePhone12
          ? [storeLoginKey(storePhone12), ownerLoginKey(storePhone12)]
          : phone12
            ? [ownerLoginKey(phone12), storeLoginKey(phone12)]
            : [];
    const password = typeof body?.password === "string" ? body.password : "";

    if (keys.length === 0 || !password) {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 }
      );
    }

    let auth = null;
    for (const key of keys) {
      auth = (await authenticateUser(key, password)).data;
      if (auth) break;
    }
    if (!auth) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    const session: SessionPayload = {
      userId: auth.user.id,
      email: auth.user.email,
      name: auth.user.name,
      role: auth.user.role,
      partnerStoreId: auth.partnerStore?.id ?? null,
    };

    // Admins also need a tap in the admin Telegram chat; the session is issued by /api/auth/admin-approval.
    if (session.role === "ADMIN" && isAdminApprovalRequired()) {
      const approvalId = await requestAdminApproval(
        { panel: "web", login: session.email, ip: clientIp(request), userAgent: request.headers.get("user-agent") ?? "" },
        session,
      );
      if (!approvalId) {
        return NextResponse.json({ error: "Telegram tasdiqlash so'rovini yuborib bo'lmadi." }, { status: 503 });
      }
      return NextResponse.json({ approvalRequired: true, approvalId }, { status: 202 });
    }

    return withSessionCookie(NextResponse.json({ user: auth.user, partnerStore: auth.partnerStore }), await signSessionToken(session));
  } catch {
    return NextResponse.json({ error: "Login failed." }, { status: 400 });
  }
}
