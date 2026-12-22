import { NextRequest, NextResponse } from "next/server";
import { generateProvisioningQr } from "@/lib/provisioning";
import { getMdmSession } from "@/lib/auth";
import { findDeviceById } from "@/lib/store";

/** GET ?deviceId= — QR that carries this device's secret enrollment code. */
export async function GET(req: NextRequest) {
  const session = await getMdmSession(req);
  if (!session || !session.storeId) {
    return NextResponse.json({ error: "Avtorizatsiya talab qilinadi" }, { status: 401 });
  }

  const deviceId = req.nextUrl.searchParams.get("deviceId");
  const device = deviceId ? await findDeviceById(deviceId) : null;
  if (!device || device.storeId !== session.storeId) {
    return NextResponse.json({ error: "Qurilma topilmadi" }, { status: 404 });
  }

  const serverUrl =
    process.env.NEXT_PUBLIC_SERVER_URL ?? `${req.nextUrl.protocol}//${req.nextUrl.host}`;

  try {
    const result = await generateProvisioningQr({
      serverUrl,
      storeId: device.storeId,
      enrollmentCode: device.enrollmentCode,
      apkUrl: process.env.ANDROID_AGENT_APK_URL || undefined,
      apkChecksum: process.env.ANDROID_AGENT_SIGNATURE_CHECKSUM || undefined,
    });
    return NextResponse.json({
      enrollmentCode: device.enrollmentCode,
      qrBase64: result.qrBase64,
      json: result.json,
    });
  } catch (err) {
    console.error("[provisioning/qr]", err);
    return NextResponse.json({ error: "QR yaratishda xato" }, { status: 500 });
  }
}
