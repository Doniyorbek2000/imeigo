import { NextRequest, NextResponse } from "next/server";
import { findDevicePhoto } from "@/lib/device-photo";
import { rateLimit } from "@/lib/rate-limit";
import { decodeTac } from "@/lib/tac-db";

/**
 * GET /api/device-photo?tac=12345678: a free photo of the model behind this TAC, or { photo: null }.
 * Takes a TAC, not a model name, so it can only look up models from our own TAC database (no open search proxy).
 */
export const dynamic = "force-dynamic";

const LIMIT_PER_MINUTE = 30;

export async function GET(request: NextRequest) {
  const limited = rateLimit(request, "device-photo", LIMIT_PER_MINUTE, 60_000);
  if (limited) return limited;
  const tac = request.nextUrl.searchParams.get("tac") ?? "";
  if (!/^\d{8}$/.test(tac)) return NextResponse.json({ error: "tac must be 8 digits" }, { status: 400 });

  const device = decodeTac(tac);
  const photo = device.recognized ? await findDevicePhoto(device.brand, device.model) : null;
  return NextResponse.json({ photo }, { headers: { "Cache-Control": "public, max-age=86400" } });
}
