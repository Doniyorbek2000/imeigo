import { NextResponse } from "next/server";
import { getBannerImage } from "@/lib/banners";

/** The banner image. The URL carries ?v=<updatedAt>, so it can be cached for a long time. */
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!/^[\w-]{1,64}$/.test(id)) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  const image = await getBannerImage(id);
  if (!image) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  return new NextResponse(Buffer.from(image.bytes), {
    headers: {
      "Content-Type": image.type,
      "Cache-Control": "public, max-age=604800, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
