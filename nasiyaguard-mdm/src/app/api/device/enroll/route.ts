import { NextRequest, NextResponse } from "next/server";
import { bindAgentToDevice, getStoreById } from "@/lib/store";

/**
 * Called by the agent on the phone right after provisioning.
 * The store must first create the device in the dashboard; the agent proves it is that
 * device with the secret enrollment code (from the QR) plus the matching IMEI.
 */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      enrollmentCode?: string;
      imei?: string;
      fcmToken?: string;
    };

    if (typeof body.enrollmentCode !== "string" || typeof body.imei !== "string") {
      return NextResponse.json({ error: "enrollmentCode va imei talab qilinadi" }, { status: 400 });
    }

    const result = await bindAgentToDevice({
      enrollmentCode: body.enrollmentCode,
      imei: body.imei.replace(/\D/g, ""),
      fcmToken: typeof body.fcmToken === "string" && body.fcmToken ? body.fcmToken : null,
    });

    if (result === "NOT_FOUND") {
      return NextResponse.json({ error: "Enrollment code topilmadi" }, { status: 404 });
    }
    if (result === "IMEI_MISMATCH") {
      return NextResponse.json({ error: "IMEI bu enrollment code'ga mos emas" }, { status: 409 });
    }

    return NextResponse.json({
      ok: true,
      // Flat: both agents read these at the top level.
      deviceId: result.id,
      status: result.status,
      lockMessage: result.lockMessage,
      storePhone: (await getStoreById(result.storeId))?.phone ?? null,
    });
  } catch (err) {
    console.error("[device/enroll]", err);
    return NextResponse.json({ error: "Server xatosi" }, { status: 500 });
  }
}
