import { NextRequest, NextResponse } from "next/server";
import { findDeviceByEnrollmentCode, withDb } from "@/lib/store";
import { prisma } from "@/lib/prisma";
import * as fs from "fs";
import * as path from "path";

// Next 15: dynamic route params arrive as a Promise.
type Params = { params: Promise<{ id: string }> };

/**
 * POST /api/device/[id]/location — agent GPS natijasini yuboradi
 *
 * Agent GET_LOCATION buyrug'idan keyin GPS koordinatalarni yuboradi.
 * Body: { code: string, latitude: number, longitude: number }
 */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const body = (await req.json()) as {
      code?: string;
      latitude?: number;
      longitude?: number;
    };

    if (typeof body.code !== "string") {
      return NextResponse.json({ error: "code talab qilinadi" }, { status: 400 });
    }
    if (typeof body.latitude !== "number" || typeof body.longitude !== "number") {
      return NextResponse.json({ error: "latitude va longitude talab qilinadi" }, { status: 400 });
    }

    const device = await findDeviceByEnrollmentCode(body.code);
    if (!device || device.id !== (await params).id) {
      return NextResponse.json({ error: "Qurilma topilmadi" }, { status: 404 });
    }

    await withDb(
      async () => {
        await prisma.device.update({
          where: { id: device.id },
          data: {
            latitude: body.latitude,
            longitude: body.longitude,
            lastSeen: new Date(),
          },
        });
      },
      (db) => {
        const idx = db.devices.findIndex((d) => d.id === device.id);
        if (idx !== -1) {
          db.devices[idx] = {
            ...db.devices[idx],
            latitude: body.latitude!,
            longitude: body.longitude!,
            lastSeen: new Date().toISOString(),
          };
          const dbPath = path.join(process.cwd(), ".local-demo-db.json");
          fs.writeFileSync(dbPath, JSON.stringify(db, null, 2), "utf8");
        }
      }
    );

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[device/[id]/location]", err);
    return NextResponse.json({ error: "Server xatosi" }, { status: 500 });
  }
}
