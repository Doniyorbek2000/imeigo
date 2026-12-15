import { NextRequest, NextResponse } from "next/server";
import { getMdmSession } from "@/lib/auth";
import {
  findDeviceById,
  issueCommand,
  setScheduleStatusManually,
  withDb,
  StoredPaymentSchedule,
  PaymentStatus,
} from "@/lib/store";
import { pushCommand } from "@/lib/push";
import { prisma } from "@/lib/prisma";
import * as crypto from "crypto";
import * as fs from "fs";
import * as path from "path";

// Next 15: dynamic route params arrive as a Promise.
type Params = { params: Promise<{ id: string }> };

/** Upper bound for one installment (so'm): far above any phone price, and inside the DB's 32-bit Int. */
const MAX_AMOUNT = 1_000_000_000;

/**
 * GET /api/device/[id]/payments — qurilma to'lov jadvalini olish
 */
export async function GET(req: NextRequest, { params }: Params) {
  const session = await getMdmSession(req);
  if (!session || !session.storeId) {
    return NextResponse.json({ error: "Avtorizatsiya talab qilinadi" }, { status: 401 });
  }

  const device = await findDeviceById((await params).id);
  if (!device || device.storeId !== session.storeId) {
    return NextResponse.json({ error: "Qurilma topilmadi" }, { status: 404 });
  }

  const schedules = await withDb(
    async () => {
      const rows = await prisma.paymentSchedule.findMany({
        where: { deviceId: device.id },
        orderBy: { dueDate: "asc" },
      });
      return rows.map((s) => ({
        id: s.id,
        deviceId: s.deviceId,
        dueDate: s.dueDate.toISOString(),
        amount: s.amount,
        status: s.status as PaymentStatus,
        paidAt: s.paidAt ? s.paidAt.toISOString() : null,
        provider: s.provider,
        transactionId: s.transactionId,
      }));
    },
    (db) =>
      db.paymentSchedules
        .filter((s) => s.deviceId === device.id)
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
  );

  return NextResponse.json({ schedules });
}

/**
 * POST /api/device/[id]/payments — yangi to'lov jadval yozuvi qo'shish
 *
 * Body: { dueDate: string (ISO), amount: number, status?: PaymentStatus }
 */
export async function POST(req: NextRequest, { params }: Params) {
  const session = await getMdmSession(req);
  if (!session || !session.storeId) {
    return NextResponse.json({ error: "Avtorizatsiya talab qilinadi" }, { status: 401 });
  }

  const device = await findDeviceById((await params).id);
  if (!device || device.storeId !== session.storeId) {
    return NextResponse.json({ error: "Qurilma topilmadi" }, { status: 404 });
  }

  const body = (await req.json().catch(() => null)) as {
    dueDate?: unknown;
    amount?: unknown;
    status?: string;
  } | null;
  if (!body) return NextResponse.json({ error: "Noto'g'ri so'rov" }, { status: 400 });

  const dueMs = typeof body.dueDate === "string" ? Date.parse(body.dueDate) : NaN;
  const amount = body.amount;
  if (Number.isNaN(dueMs) || typeof amount !== "number" || !Number.isInteger(amount) || amount <= 0 || amount > MAX_AMOUNT) {
    return NextResponse.json(
      { error: "dueDate (sana) va musbat butun amount (so'm) talab qilinadi" },
      { status: 400 }
    );
  }

  // No PAID on create: a paid row must also move paidAmount, which only PATCH (setScheduleStatusManually) does.
  const validStatuses: PaymentStatus[] = ["PENDING", "OVERDUE"];
  const status: PaymentStatus = validStatuses.includes(body.status as PaymentStatus)
    ? (body.status as PaymentStatus)
    : "PENDING";

  const schedule = await withDb<StoredPaymentSchedule>(
    async () => {
      const created = await prisma.paymentSchedule.create({
        data: {
          deviceId: device.id,
          dueDate: new Date(dueMs),
          amount,
          status,
        },
      });
      return {
        id: created.id,
        deviceId: created.deviceId,
        dueDate: created.dueDate.toISOString(),
        amount: created.amount,
        status: created.status as PaymentStatus,
        paidAt: created.paidAt ? created.paidAt.toISOString() : null,
        provider: created.provider,
        transactionId: created.transactionId,
      };
    },
    (db) => {
      const newSchedule: StoredPaymentSchedule = {
        id: crypto.randomBytes(10).toString("hex"),
        deviceId: device.id,
        dueDate: new Date(dueMs).toISOString(),
        amount,
        status,
        paidAt: null,
        provider: null,
        transactionId: null,
      };
      db.paymentSchedules.push(newSchedule);
      const dbPath = path.join(process.cwd(), ".local-demo-db.json");
      fs.writeFileSync(dbPath, JSON.stringify(db, null, 2), "utf8");
      return newSchedule;
    }
  );

  return NextResponse.json({ ok: true, schedule }, { status: 201 });
}

/**
 * PATCH /api/device/[id]/payments — store marks a schedule entry by hand (e.g. cash paid at the counter).
 *
 * Body: { scheduleId: string, status: PaymentStatus }
 * Marking PAID adds the amount to the device's paid total; a locked device is unlocked
 * at once (same rule as a Click/Payme payment), and PAID_OFF follows when the debt is covered.
 */
export async function PATCH(req: NextRequest, { params }: Params) {
  const session = await getMdmSession(req);
  if (!session || !session.storeId) {
    return NextResponse.json({ error: "Avtorizatsiya talab qilinadi" }, { status: 401 });
  }

  const device = await findDeviceById((await params).id);
  if (!device || device.storeId !== session.storeId) {
    return NextResponse.json({ error: "Qurilma topilmadi" }, { status: 404 });
  }

  const body = ((await req.json().catch(() => null)) ?? {}) as { scheduleId?: string; status?: string };
  const validStatuses: PaymentStatus[] = ["PAID", "PENDING", "OVERDUE"];
  if (typeof body.scheduleId !== "string" || !validStatuses.includes(body.status as PaymentStatus)) {
    return NextResponse.json(
      { error: "scheduleId va to'g'ri status talab qilinadi" },
      { status: 400 }
    );
  }
  const status = body.status as PaymentStatus;

  const result = await setScheduleStatusManually({ deviceId: device.id, scheduleId: body.scheduleId, status });
  if (result.outcome === "NOT_FOUND") {
    return NextResponse.json({ error: "Jadval yozuvi topilmadi" }, { status: 404 });
  }
  if (result.outcome === "GATEWAY_PAID") {
    return NextResponse.json(
      { error: "Click/Payme orqali to'langan yozuvni qo'lda o'zgartirib bo'lmaydi" },
      { status: 409 }
    );
  }

  let unlocked = false;
  if (status === "PAID" && result.previousDeviceStatus === "LOCKED") {
    const log = await issueCommand({ deviceId: device.id, command: "UNLOCK", issuedBy: session.email });
    if (log) {
      unlocked = true;
      void pushCommand(device, "UNLOCK", log.id).catch((err) =>
        console.error("[device/payments] Push failed:", err)
      );
    }
  }

  return NextResponse.json({ ok: true, schedule: result.schedule, device: result.device, unlocked });
}
