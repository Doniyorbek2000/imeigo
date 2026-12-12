import { ImageResponse } from "next/og";
import { appIconArt } from "@/lib/app-icon";

// Android needs 192 and 512 PNGs to offer "Install app"; full-bleed art doubles as the maskable icon.
const SIZES = new Set([192, 512]);

export async function GET(_req: Request, { params }: { params: Promise<{ size: string }> }) {
  const px = Number((await params).size);
  if (!SIZES.has(px)) return new Response("Not found", { status: 404 });
  return new ImageResponse(appIconArt(px), {
    width: px,
    height: px,
    headers: { "Cache-Control": "public, max-age=604800, immutable" },
  });
}
