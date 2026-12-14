import { NextRequest, NextResponse } from "next/server";
import { getAppReleases, setAppRelease } from "@/lib/app-release";
import { APP_PLATFORMS, isAppVersion } from "@/lib/app-version";
import { requireAdmin } from "../require-admin";

export async function GET() {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;
  return NextResponse.json(await getAppReleases());
}

/** { platform: "android" | "ios", version: "1.4", force?: boolean } → that platform's apps below 1.4 are asked to update. */
export async function POST(request: NextRequest) {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;
  const body = (await request.json().catch(() => null)) as { platform?: unknown; version?: unknown; force?: unknown } | null;
  const platform = APP_PLATFORMS.find((p) => p === body?.platform);
  if (!platform || !isAppVersion(body?.version)) return NextResponse.json({ error: "BAD_INPUT" }, { status: 400 });
  await setAppRelease(platform, body.version, body.force === true);
  return NextResponse.json(await getAppReleases());
}
