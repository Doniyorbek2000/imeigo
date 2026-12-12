import { NextRequest, NextResponse } from "next/server";
import { updateDeviceHeartbeat } from "@/lib/store";

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      enrollmentCode?: unknown;
      batteryPercent?: unknown;
      latitude?: unknown;
      longitude?: unknown;
    };

    if (typeof body.enrollmentCode !== "string") {
      return NextResponse.json({ error: "enrollmentCode required" }, { status: 400 });
    }

    const device = await updateDeviceHeartbeat({
      enrollmentCode: body.enrollmentCode,
      batteryPercent: num(body.batteryPercent) ?? 0,
      latitude: num(body.latitude),
      longitude: num(body.longitude),
    });
    if (!device) {
      return NextResponse.json({ error: "Device not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[device/location]", err);
    return NextResponse.json({ error: "Server xatosi" }, { status: 500 });
  }
}
