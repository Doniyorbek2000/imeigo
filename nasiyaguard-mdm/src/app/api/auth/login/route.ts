import { NextRequest, NextResponse } from "next/server";
import { authenticateMdmUser } from "@/lib/store";
import { isSuperAdminApprovalRequired, setMdmSessionCookie } from "@/lib/auth";
import { startSuperAdminApproval } from "@/lib/admin-approval";
import { clientIp, rateLimit } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  const limited = rateLimit(req, "mdm-login", 10, 10 * 60 * 1000);
  if (limited) return limited;
  try {
    const { email, password } = (await req.json()) as { email?: string; password?: string };
    if (typeof email !== "string" || typeof password !== "string" || !email || !password) {
      return NextResponse.json({ error: "Email va parol kerak" }, { status: 400 });
    }

    const result = await authenticateMdmUser(email, password);
    if (!result) {
      return NextResponse.json({ error: "Noto'g'ri email yoki parol" }, { status: 401 });
    }

    const user = { userId: result.user.id, email: result.user.email, role: result.user.role, storeId: result.user.storeId };

    // The super admin also needs a tap in the admin Telegram chat; the session comes from /api/auth/login-approval.
    if (user.role === "SUPER_ADMIN" && isSuperAdminApprovalRequired()) {
      const approvalId = await startSuperAdminApproval(user, clientIp(req), req.headers.get("user-agent") ?? "");
      if (!approvalId) return NextResponse.json({ error: "Telegram tasdiqlash so'rovini yuborib bo'lmadi" }, { status: 503 });
      return NextResponse.json({ approvalRequired: true, approvalId }, { status: 202 });
    }

    const res = NextResponse.json({
      ok: true,
      user: { id: user.userId, ...user },
      store: result.store,
    });
    return setMdmSessionCookie(res, user);
  } catch (err) {
    console.error("[login]", err);
    return NextResponse.json({ error: "Server xatosi" }, { status: 500 });
  }
}
