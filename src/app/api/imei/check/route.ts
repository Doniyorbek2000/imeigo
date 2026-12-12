import { NextRequest, NextResponse } from "next/server";
import { lookupImei, lookupSerial } from "@/lib/imei-service";
import { rateLimit } from "@/lib/rate-limit";

// A real buyer checks a handful of phones; 30/min per IP stops bulk scraping of the registry.
const CHECK_LIMIT = 30;
const CHECK_WINDOW_MS = 60 * 1000;

async function check(request: NextRequest, imei: string, serial: string) {
  const limited = rateLimit(request, "check", CHECK_LIMIT, CHECK_WINDOW_MS);
  if (limited) return limited;

  if (serial.trim()) {
    const found = await lookupSerial(serial, { channel: "WEB" });
    if (found.kind === "invalid") {
      return NextResponse.json({ error: "INVALID_SERIAL" }, { status: 400 });
    }
    if (found.kind === "not_found") {
      return NextResponse.json({ error: "SERIAL_NOT_FOUND", serial: found.serial }, { status: 404 });
    }
    return NextResponse.json(found.response);
  }

  if (!imei.trim()) {
    return NextResponse.json({ error: "IMEI is required" }, { status: 400 });
  }
  return NextResponse.json(await lookupImei(imei, { channel: "WEB" }));
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  return check(request, params.get("imei") ?? "", params.get("serial") ?? "");
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const text = (v: unknown) => (typeof v === "string" ? v : "");
  return check(request, text(body.imei), text(body.serial));
}
