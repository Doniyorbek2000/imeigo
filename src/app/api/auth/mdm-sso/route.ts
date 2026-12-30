import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { MDM_SSO_TTL_S, signMdmSsoToken } from "@/lib/mdm-sso";
import { getPartnerStore } from "@/lib/store";

/** Relative Location: behind nginx the request URL carries the internal host, not the public one. */
function redirectTo(location: string): NextResponse {
  return new NextResponse(null, { status: 303, headers: { Location: location, "Cache-Control": "no-store" } });
}

/**
 * GET /api/auth/mdm-sso[?to=shop] — the store cabinet's "Nasiya savdo" and "Ombor" buttons. One store account serves both
 * apps: this signs a 60-second token for the NasiyaGuard panel (/mdm), which signs the store in there.
 */
export async function GET(req: NextRequest) {
  const isShop = req.nextUrl.searchParams.get("to") === "shop";
  const session = await getCurrentSession();
  if (!session || session.role !== "PARTNER" || !session.partnerStoreId) return redirectTo("/partner");

  const secret = process.env.MDM_BOT_SECRET;
  // Without the shared secret the panel still works with its own login.
  if (!secret) return redirectTo(isShop ? "/mdm/shop" : "/mdm/dashboard");

  const store = await getPartnerStore(session.partnerStoreId);
  if (!store) return redirectTo("/partner");

  const token = signMdmSsoToken(
    {
      sub: session.userId,
      email: session.email.toLowerCase(),
      storeName: store.storeName,
      ownerName: session.name,
      phone: store.phone,
      city: store.city,
      verified: store.verified,
      exp: Math.floor(Date.now() / 1000) + MDM_SSO_TTL_S,
    },
    secret,
  );
  return redirectTo(`/mdm/api/auth/sso?t=${encodeURIComponent(token)}${isShop ? "&to=shop" : ""}`);
}
