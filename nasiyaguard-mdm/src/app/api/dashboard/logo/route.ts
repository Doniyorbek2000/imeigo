import { NextRequest, NextResponse } from "next/server";
import { requireStore } from "@/lib/access";
import { parseLogo, setStoreLogo, storeLogoPath } from "@/lib/store-logo";

export async function GET(req: NextRequest) {
  const session = await requireStore(req, "OWNER");
  if (session instanceof NextResponse) return session;
  return NextResponse.json({ logo: await storeLogoPath(session.storeId) });
}

/** PATCH { png } — base64 PNG up to 512x512, or null to remove the logo. */
export async function PATCH(req: NextRequest) {
  const session = await requireStore(req, "OWNER");
  if (session instanceof NextResponse) return session;
  const body = (await req.json().catch(() => null)) as { png?: unknown } | null;
  const png = body?.png === null ? null : parseLogo(body?.png);
  if (!png && body?.png !== null) return NextResponse.json({ error: "Rasm mos emas. Boshqa rasm tanlang." }, { status: 400 });
  await setStoreLogo(session.storeId, png);
  return NextResponse.json({ logo: await storeLogoPath(session.storeId) });
}
