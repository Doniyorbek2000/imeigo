import { NextResponse } from "next/server";
import { listPublicBanners } from "@/lib/banners";

export const dynamic = "force-dynamic";

/** Public: active home-screen ads in display order. Images are at /api/banners/<id>/image?v=<version>. */
export async function GET() {
  return NextResponse.json({ banners: await listPublicBanners() });
}
