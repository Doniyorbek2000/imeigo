import { NextRequest, NextResponse } from "next/server";
import { registerPartnerAccount } from "@/lib/store";
import { normalizeEmail } from "@/lib/owner";
import { announceNewPartner } from "@/lib/telegram/events";
import { SESSION_COOKIE_NAME, signSessionToken } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";

export async function POST(request: NextRequest) {
  const limited = rateLimit(request, "register", 5, 60 * 60 * 1000);
  if (limited) return limited;
  try {
    const body = await request.json();
    // A real address only: a "tel:..." login would squat a phone owner's sign-in key.
    const email = normalizeEmail(typeof body?.email === "string" ? body.email : "") ?? "";
    const password = typeof body?.password === "string" ? body.password : "";
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const storeName =
      typeof body?.storeName === "string" ? body.storeName.trim() : "";
    const city =
      typeof body?.city === "string" ? body.city.trim() : "Toshkent";
    const address =
      typeof body?.address === "string" ? body.address.trim() : "";
    const phone = typeof body?.phone === "string" ? body.phone.trim() : "";
    const taxId = typeof body?.taxId === "string" ? body.taxId.replace(/\D/g, "") : "";

    if (!email || !password || !name || !storeName || !phone) {
      return NextResponse.json(
        { error: "All required partner fields must be filled." },
        { status: 400 }
      );
    }

    // STIR (legal entity, 9 digits) or PINFL (sole trader, 14 digits); admin checks it before verifying.
    if (taxId.length !== 9 && taxId.length !== 14) {
      return NextResponse.json(
        { error: "STIR must be 9 digits (or PINFL 14 digits)." },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters." },
        { status: 400 }
      );
    }

    const { data } = await registerPartnerAccount({
      email,
      password,
      name,
      storeName,
      city,
      address,
      phone,
      taxId,
    });

    if ("error" in data) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    if (data.partnerStore) await announceNewPartner(data.partnerStore);

    const token = await signSessionToken({
      userId: data.user.id,
      email: data.user.email,
      name: data.user.name,
      role: data.user.role,
      partnerStoreId: data.partnerStore?.id ?? null,
    });

    const response = NextResponse.json(
      { user: data.user, partnerStore: data.partnerStore },
      { status: 201 }
    );

    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });

    return response;
  } catch {
    return NextResponse.json(
      { error: "Registration failed." },
      { status: 400 }
    );
  }
}
