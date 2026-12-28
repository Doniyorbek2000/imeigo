import { NextRequest, NextResponse } from "next/server";
import { requireStore } from "@/lib/access";
import { ConnectError, connectAccount, isOwnState } from "@/lib/instagram";
import { callbackUrl, customersUrl } from "@/lib/instagram-urls";

/** Instagram returns here with ?code or ?error. */
export async function GET(req: NextRequest) {
  const access = await requireStore(req, "OWNER");
  if (access instanceof NextResponse) return NextResponse.redirect(customersUrl(req, "error"));
  const q = req.nextUrl.searchParams;
  if (q.get("error")) return NextResponse.redirect(customersUrl(req, "denied"));
  const code = q.get("code") ?? "";
  if (!code || !(await isOwnState(q.get("state") ?? "", access))) return NextResponse.redirect(customersUrl(req, "error"));
  try {
    await connectAccount(access.storeId, code, callbackUrl(req));
    return NextResponse.redirect(customersUrl(req, "ok"));
  } catch (err) {
    console.error("[instagram callback]", err instanceof Error ? err.message : err);
    return NextResponse.redirect(customersUrl(req, err instanceof ConnectError ? err.reason : "error"));
  }
}
