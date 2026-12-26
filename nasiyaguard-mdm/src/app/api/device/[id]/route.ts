import { NextRequest, NextResponse } from "next/server";
import { getMdmSession } from "@/lib/auth";
import { findDeviceById, withDb, writeDemoDb } from "@/lib/store";
import { prisma } from "@/lib/prisma";
import { withdrawFromImeiRegistry } from "@/lib/registry-sync";

// Next 15: dynamic route params arrive as a Promise.
type Params = { params: Promise<{ id: string }> };

/**
 * DELETE /api/device/[id] — qurilmani o'chirish (faqat store-owner)
 */
export async function DELETE(req: NextRequest, { params }: Params) {
  const session = await getMdmSession(req);
  if (!session || !session.storeId) {
    return NextResponse.json({ error: "Avtorizatsiya talab qilinadi" }, { status: 401 });
  }

  const device = await findDeviceById((await params).id);
  if (!device || device.storeId !== session.storeId) {
    return NextResponse.json({ error: "Qurilma topilmadi" }, { status: 404 });
  }

  // Withdraw from the buyer-facing registry first: once the device row is gone nothing could clear
  // its "on installment" record, and buyers would see the phone as on credit forever.
  if ((await withdrawFromImeiRegistry(device.id)) === "FAILED") {
    return NextResponse.json(
      { error: "IMEI bazasini yangilab bo'lmadi. Bir ozdan keyin qayta urinib ko'ring." },
      { status: 502 }
    );
  }

  await withDb(
    async () => {
      await prisma.$transaction([
        prisma.paymentSchedule.deleteMany({ where: { deviceId: device.id } }),
        prisma.commandLog.deleteMany({ where: { deviceId: device.id } }),
        prisma.device.delete({ where: { id: device.id } }),
      ]);
    },
    (db) => {
      db.devices = db.devices.filter((d) => d.id !== device.id);
      db.paymentSchedules = db.paymentSchedules.filter((s) => s.deviceId !== device.id);
      db.commandLogs = db.commandLogs.filter((c) => c.deviceId !== device.id);
      db.contracts = db.contracts?.filter((c) => c.deviceId !== device.id);
      db.collectionNotes = db.collectionNotes?.filter((n) => n.deviceId !== device.id);
      writeDemoDb(db);
    }
  );

  return NextResponse.json({ ok: true });
}
