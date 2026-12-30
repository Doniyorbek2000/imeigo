import { NextRequest, NextResponse } from "next/server";
import { getAgentRelease } from "@/lib/agent-release";
import { phoneTerms } from "@/lib/auto-lock";
import { phoneInstallment } from "@/lib/buyer";
import {
  findDeviceByEnrollmentCode,
  getPendingCommands,
  markCommandExecuted,
  updateDeviceHeartbeat,
} from "@/lib/store";

function optionalNumber(v: string | null): number | undefined {
  if (v === null || v === "") return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}

/**
 * GET /api/device/status?code=ENC-...&battery=72&lat=41.3&lon=69.2&protected=1
 * Agent heartbeat (every 5 min). Returns device status, the buyer's installment and pending commands.
 */
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const code = params.get("code");
  if (!code) {
    return NextResponse.json({ error: "code param required" }, { status: 400 });
  }

  const isProtected = params.get("protected"); // agents before 1.0.3 do not send it
  const battery = optionalNumber(params.get("battery"));
  if (battery !== undefined) {
    await updateDeviceHeartbeat({
      enrollmentCode: code,
      batteryPercent: battery,
      latitude: optionalNumber(params.get("lat")),
      longitude: optionalNumber(params.get("lon")),
      isProtected: isProtected === null ? undefined : isProtected === "1",
    });
  }

  const device = await findDeviceByEnrollmentCode(code);
  if (!device) {
    // The store deleted the phone: the agent unlocks it and, a day later, gives up control of it.
    return NextResponse.json({ error: "Device not found", released: true }, { status: 404 });
  }

  const [pendingCommands, terms, release, installment] = await Promise.all([
    getPendingCommands(device.id),
    phoneTerms(device),
    getAgentRelease(),
    phoneInstallment(device),
  ]);

  return NextResponse.json({
    status: device.status,
    lockMessage: device.lockMessage,
    ...terms,
    installment,
    agentVersion: release?.versionCode ?? null,
    pendingCommands: pendingCommands.map((c) => ({ id: c.id, command: c.command })),
  });
}

/** POST { code, commandId } — agent acknowledges it executed a command. */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { code?: unknown; commandId?: unknown };
  if (typeof body.code !== "string" || typeof body.commandId !== "string") {
    return NextResponse.json({ error: "code va commandId talab qilinadi" }, { status: 400 });
  }
  const device = await findDeviceByEnrollmentCode(body.code);
  if (!device) {
    return NextResponse.json({ error: "Device not found" }, { status: 404 });
  }
  const ok = await markCommandExecuted(body.commandId, device.id);
  return NextResponse.json({ ok }, { status: ok ? 200 : 404 });
}
