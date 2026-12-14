import { NextResponse } from "next/server";
import { getAppReleases } from "@/lib/app-release";

/** Public: the newest store-app version per platform, read by the app on start to ask for an update. */
export async function GET() {
  return NextResponse.json(await getAppReleases(), { headers: { "Cache-Control": "public, max-age=60" } });
}
