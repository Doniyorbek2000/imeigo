import { NextRequest, NextResponse } from "next/server";
import { registerPartnerAccount } from "@/lib/store";
import { normalizeUzPhone, storeLoginKey } from "@/lib/owner";
import { verifyOtp } from "@/lib/otp";
import { announceNewPartner } from "@/lib/telegram/events";
import { signSessionToken, withSessionCookie } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";

const MIN_PASSWORD = 6;

/**
 * Store sign-up: the store's phone (proven by an SMS code) is its login; no email or STIR since 2026-12-15
 * (user's choice). The admin still verifies a store before its records go public.
 */
export async function POST(request: NextRequest) {
  const limited = rateLimit(request, "register", 5, 60 * 60 * 1000);
  if (limited) return limited;
  try {
    const body = await request.json();
    const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
    const password = typeof body?.password === "string" ? body.password : "";
    const name = str(body?.name);
    const storeName = str(body?.storeName);
    const city = str(body?.city) || "Toshkent";
    const address = str(body?.address);
    const phone12 = normalizeUzPhone(str(body?.phone));

    if (!name || !storeName) return NextResponse.json({ error: "GENERIC" }, { status: 400 });
    if (!phone12) return NextResponse.json({ error: "INVALID_PHONE" }, { status: 400 });
    if (password.length < MIN_PASSWORD) return NextResponse.json({ error: "INVALID_PASSWORD" }, { status: 400 });
    if (!(await verifyOtp(phone12, "STORE_REGISTER", str(body?.code)))) {
      return NextResponse.json({ error: "INVALID_CODE" }, { status: 400 });
    }

    const { data } = await registerPartnerAccount({
      email: storeLoginKey(phone12),
      password,
      name,
      storeName,
      city,
      address,
      phone: `+${phone12}`,
      taxId: null,
    });
    if ("error" in data) return NextResponse.json({ error: "PHONE_EXISTS" }, { status: 409 });

    if (data.partnerStore) await announceNewPartner(data.partnerStore);

    const token = await signSessionToken({
      userId: data.user.id,
      email: data.user.email,
      name: data.user.name,
      role: data.user.role,
      partnerStoreId: data.partnerStore?.id ?? null,
    });
    return withSessionCookie(NextResponse.json({ user: data.user, partnerStore: data.partnerStore }, { status: 201 }), token);
  } catch {
    return NextResponse.json({ error: "GENERIC" }, { status: 400 });
  }
}
