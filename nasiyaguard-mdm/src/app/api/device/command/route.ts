import { NextRequest, NextResponse } from "next/server";
import { requireStore } from "@/lib/access";
import { canCommand, findDeviceById, getStoreById, issueCommand, MdmCommandType } from "@/lib/store";
import { pushCommand } from "@/lib/push";

const VALID_COMMANDS: MdmCommandType[] = ["LOCK", "UNLOCK", "SEND_REMINDER", "GET_LOCATION"];

export async function POST(req: NextRequest) {
  const session = await requireStore(req, "COLLECT");
  if (session instanceof NextResponse) return session;

  try {
    const body = (await req.json()) as {
      deviceId?: string;
      command?: string;
      lockMessage?: string;
    };

    if (typeof body.deviceId !== "string" || typeof body.command !== "string") {
      return NextResponse.json({ error: "deviceId va command talab qilinadi" }, { status: 400 });
    }
    const command = body.command as MdmCommandType;
    if (!VALID_COMMANDS.includes(command)) {
      return NextResponse.json({ error: "Noto'g'ri command" }, { status: 400 });
    }

    // A store may only command its own devices.
    const device = await findDeviceById(body.deviceId);
    if (!device || device.storeId !== session.storeId) {
      return NextResponse.json({ error: "Qurilma topilmadi" }, { status: 404 });
    }

    if (!canCommand(device.platform, command)) {
      return NextResponse.json({ error: "iPhone masofadan boshqarilmaydi. Mijozga qo'ng'iroq qiling" }, { status: 409 });
    }
    if (command === "LOCK" && device.status === "PAID_OFF") {
      return NextResponse.json({ error: "To'liq to'langan qurilmani bloklab bo'lmaydi" }, { status: 409 });
    }
    if (command === "LOCK" && !(await getStoreById(session.storeId))?.isVerified) {
      return NextResponse.json({ error: "Do'kon tasdiqlanmagan: bloklash mumkin emas" }, { status: 403 });
    }

    const lockMessage =
      typeof body.lockMessage === "string" ? body.lockMessage.trim().slice(0, 300) : undefined;

    const log = await issueCommand({
      deviceId: device.id,
      command,
      issuedBy: session.email,
      lockMessage,
    });

    // Push instant notification to device (FCM/APNs)
    if (log) {
      void pushCommand(device, command, log.id, lockMessage).catch((err) =>
        console.error("[device/command] Push failed:", err)
      );
    }

    return NextResponse.json({ ok: true, log });
  } catch (err) {
    console.error("[device/command]", err);
    return NextResponse.json({ error: "Server xatosi" }, { status: 500 });
  }
}
