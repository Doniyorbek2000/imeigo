import { NextRequest, NextResponse } from "next/server";
import { getMdmSession, setMdmSessionCookie } from "@/lib/auth";
import { BASE_PATH } from "@/lib/base-path";
import { rateLimit } from "@/lib/rate-limit";
import { claimTokenOnce, signInFromWeb, verifyWebSsoToken } from "@/lib/web-sso";

const SSO_LIMIT = 30;
const SSO_WINDOW_MS = 10 * 60 * 1000;

/** Relative Location: behind nginx req.url carries the internal host, not the public one. */
function redirectTo(path: string): NextResponse {
  return new NextResponse(null, { status: 303, headers: { Location: `${BASE_PATH}${path}`, "Cache-Control": "no-store" } });
}

/** GET /api/auth/sso?t=<token>[&to=shop] — entry from the IMEI web store cabinet ("Nasiya savdo", "Ombor"). */
export async function GET(req: NextRequest) {
  const limited = rateLimit(req, "mdm-sso", SSO_LIMIT, SSO_WINDOW_MS);
  if (limited) return limited;

  const payload = verifyWebSsoToken(req.nextUrl.searchParams.get("t") ?? "", process.env.MDM_BOT_SECRET ?? "");
  if (!payload || !claimTokenOnce(req.nextUrl.searchParams.get("t")!, payload.exp)) {
    return redirectTo("/dashboard?sso=expired");
  }

  try {
    const result = await signInFromWeb(payload, await getMdmSession(req));
    if (!result.ok) return redirectTo(`/dashboard?sso=${result.code === "LOGIN_TO_LINK" ? "link" : "denied"}`);
    return setMdmSessionCookie(redirectTo(req.nextUrl.searchParams.get("to") === "shop" ? "/shop" : "/dashboard"), result.session);
  } catch (err) {
    console.error("[auth/sso]", err);
    return redirectTo("/dashboard?sso=error");
  }
}
