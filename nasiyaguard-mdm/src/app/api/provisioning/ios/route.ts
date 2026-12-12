import { NextRequest, NextResponse } from "next/server";
import { generateMobileconfig, getIosMdmSetupGuide } from "@/lib/ios-mdm";
import { getMdmSession } from "@/lib/auth";
import { findDeviceById, getStoreById } from "@/lib/store";

export async function GET(req: NextRequest) {
  const session = await getMdmSession(req);
  if (!session || !session.storeId) {
    return NextResponse.json({ error: "Avtorizatsiya talab qilinadi" }, { status: 401 });
  }

  if (req.nextUrl.searchParams.get("format") === "guide") {
    return NextResponse.json({ guide: getIosMdmSetupGuide() });
  }

  const deviceId = req.nextUrl.searchParams.get("deviceId");
  const device = deviceId ? await findDeviceById(deviceId) : null;
  if (!device || device.storeId !== session.storeId) {
    return NextResponse.json({ error: "Qurilma topilmadi" }, { status: 404 });
  }
  const store = await getStoreById(session.storeId);

  const serverUrl =
    process.env.NEXT_PUBLIC_SERVER_URL ?? `${req.nextUrl.protocol}//${req.nextUrl.host}`;

  const xml = generateMobileconfig({
    serverUrl,
    storeId: session.storeId,
    storeName: store?.name ?? "NasiyaGuard Store",
    enrollmentCode: device.enrollmentCode,
  });

  return new NextResponse(xml, {
    headers: {
      "Content-Type": "application/x-apple-aspen-config",
      "Content-Disposition": `attachment; filename="nasiyaguard-mdm.mobileconfig"`,
    },
  });
}
