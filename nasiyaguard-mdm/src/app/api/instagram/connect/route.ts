import { NextRequest, NextResponse } from "next/server";
import { requireStore } from "@/lib/access";
import { authorizeUrl, instagramConfig } from "@/lib/instagram";
import { callbackUrl, customersUrl } from "@/lib/instagram-urls";

/** Sends the store owner to Instagram's own sign-in and consent page. */
export async function GET(req: NextRequest) {
  const access = await requireStore(req, "OWNER");
  if (access instanceof NextResponse) return access;
  if (!instagramConfig()) return NextResponse.redirect(customersUrl(req, "off"));
  return NextResponse.redirect(await authorizeUrl({ storeId: access.storeId, userId: access.userId }, callbackUrl(req)));
}
