import { NextRequest } from "next/server";
import { getStoreLogo } from "@/lib/store-logo";

/** GET — a store's logo for the agent on its buyers' phones. Public, like the sign over the shop. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ storeId: string }> }) {
  const png = await getStoreLogo((await params).storeId);
  if (!png) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(png), {
    headers: { "Content-Type": "image/png", "X-Content-Type-Options": "nosniff", "Cache-Control": "public, max-age=31536000, immutable" },
  });
}
