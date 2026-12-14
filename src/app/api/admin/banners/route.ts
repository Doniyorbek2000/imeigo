import { NextRequest, NextResponse } from "next/server";
import { BANNER_MAX_BYTES, createBannerFromUpload, listBanners } from "@/lib/banners";
import { requireAdmin } from "../require-admin";

export async function GET() {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;
  return NextResponse.json({ banners: await listBanners(false) });
}

/** multipart/form-data: image (PNG/JPEG/WebP, at most 2 MB), title?, linkUrl? */
export async function POST(request: NextRequest) {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;
  // Refuse oversized bodies before buffering them.
  if (Number(request.headers.get("content-length") ?? 0) > BANNER_MAX_BYTES + 64 * 1024) {
    return NextResponse.json({ error: "TOO_LARGE" }, { status: 413 });
  }
  const form = await request.formData().catch(() => null);
  const image = form?.get("image");
  if (!(image instanceof File)) return NextResponse.json({ error: "BAD_IMAGE" }, { status: 400 });

  const result = await createBannerFromUpload({
    bytes: new Uint8Array(await image.arrayBuffer()),
    title: form?.get("title"),
    linkUrl: form?.get("linkUrl"),
  });
  if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.error === "TOO_LARGE" ? 413 : 400 });
  return NextResponse.json({ banner: result.banner }, { status: 201 });
}
