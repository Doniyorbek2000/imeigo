/**
 * iOS MDM Command Endpoint
 *
 * Apple MDM Protocol — the device polls this endpoint for pending commands
 * and reports results.
 *
 * Flow:
 *   1. Server pushes APNs silent notification to device (via lib/push.ts)
 *   2. iOS calls PUT /api/mdm/ios/command with Idle status
 *   3. Server responds with an MDM command plist (or 200 with empty body = no pending)
 *   4. Device executes the command and POSTs back with the result
 *
 * We also accept our custom JSON protocol from the iOS agent (non-supervised path).
 */

import { NextRequest, NextResponse } from "next/server";
import {
  findDeviceByEnrollmentCode,
  getPendingCommands,
  markCommandExecuted,
} from "@/lib/store";
// markCommandExecuted(commandId, deviceId) — both params required

// ─── Helpers ──────────────────────────────────────────────────────────────────

function mdmCommandPlist(commandUuid: string, commandType: string, extra: string = ""): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN"
  "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CommandUUID</key>
  <string>${commandUuid}</string>
  <key>Command</key>
  <dict>
    <key>RequestType</key>
    <string>${commandType}</string>
    ${extra}
  </dict>
</dict>
</plist>`;
}

/**
 * Credit lock = Lost Mode (supervised devices): the screen shows the store's message and the phone is
 * unusable until DisableLostMode. Not DeviceLock/ClearPasscode: ClearPasscode would wipe the owner's passcode.
 */
function mdmLockPlist(commandUuid: string, message: string): string {
  const extra = `
    <key>Message</key>
    <string>${escapeXml(message)}</string>`;
  return mdmCommandPlist(commandUuid, "EnableLostMode", extra);
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function emptyResponse(): NextResponse {
  return new NextResponse("", {
    status: 200,
    headers: { "Content-Type": "application/xml" },
  });
}

// ─── GET — device polls for commands ─────────────────────────────────────────

/**
 * GET /api/mdm/ios/command?code=ENC-...
 * Used by our iOS agent (non-supervised) to poll for pending commands.
 * Returns JSON with the first pending command (or empty).
 */
export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  if (!code) return NextResponse.json({ error: "code required" }, { status: 400 });

  const device = await findDeviceByEnrollmentCode(code);
  if (!device) return NextResponse.json({ error: "Device not found" }, { status: 404 });

  const commands = await getPendingCommands(device.id);
  const next = commands[0] ?? null;

  return NextResponse.json({
    deviceId: device.id,
    status:   device.status,
    lockMessage: device.lockMessage,
    command: next ? { id: next.id, type: next.command } : null,
  });
}

// ─── PUT — Apple MDM polling (supervised devices) ────────────────────────────

/**
 * PUT /api/mdm/ios/command
 * Apple calls this after receiving the APNs push nudge.
 * Body is a plist with Status = "Idle" | "Acknowledged" | "Error".
 */
export async function PUT(req: NextRequest) {
  let statusStr = "Idle";
  let commandUuid: string | null = null;
  let enrollmentCode: string | null = null;

  const contentType = req.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    // Our iOS agent uses JSON for simplicity
    const body = (await req.json().catch(() => ({}))) as {
      Status?: string;
      CommandUUID?: string;
      EnrollmentCode?: string;
    };
    statusStr      = body.Status ?? "Idle";
    commandUuid    = body.CommandUUID ?? null;
    enrollmentCode = body.EnrollmentCode ?? null;
  } else {
    // Parse Apple plist
    try {
      const text = await req.text();
      statusStr      = text.match(/<key>Status<\/key>\s*<string>([^<]+)/)?.[1] ?? "Idle";
      commandUuid    = text.match(/<key>CommandUUID<\/key>\s*<string>([^<]+)/)?.[1] ?? null;
      enrollmentCode = text.match(/<key>EnrollmentCode<\/key>\s*<string>([^<]+)/)?.[1] ?? null;
    } catch {
      return emptyResponse();
    }
  }

  if (!enrollmentCode) return emptyResponse();

  const device = await findDeviceByEnrollmentCode(enrollmentCode);
  if (!device) return emptyResponse();

  // ── Handle command result ──────────────────────────────────────────────────

  if (
    (statusStr === "Acknowledged" || statusStr === "Error") &&
    commandUuid
  ) {
    // Map commandUuid back to our CommandLog id
    const commands = await getPendingCommands(device.id);
    const matched = commands.find((c) => c.id === commandUuid);
    if (matched) {
      await markCommandExecuted(matched.id, device.id);
    }
  }

  // ── Send next pending command ──────────────────────────────────────────────

  const pending = await getPendingCommands(device.id);
  const next = pending[0];

  if (!next) return emptyResponse();

  // Map our command type to Apple MDM RequestType
  let plist: string;
  switch (next.command) {
    case "LOCK":
      plist = mdmLockPlist(next.id, device.lockMessage ?? "To'lov muddati o'tdi.");
      break;
    case "UNLOCK":
      plist = mdmCommandPlist(next.id, "DisableLostMode");
      break;
    case "GET_LOCATION":
      // Apple answers DeviceLocation only while the device is in Lost Mode (i.e. after LOCK).
      plist = mdmCommandPlist(next.id, "DeviceLocation");
      break;
    case "SEND_REMINDER":
      // No Apple MDM equivalent — we use push notification instead
      await markCommandExecuted(next.id, device.id);
      return emptyResponse();
    default:
      return emptyResponse();
  }

  return new NextResponse(plist, {
    status: 200,
    headers: { "Content-Type": "application/xml" },
  });
}

// ─── POST — command acknowledgement from our iOS agent ───────────────────────

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as {
    code?: string;
    commandId?: string;
  };

  if (!body.code || !body.commandId) {
    return NextResponse.json({ error: "code va commandId talab qilinadi" }, { status: 400 });
  }

  const device = await findDeviceByEnrollmentCode(body.code);
  if (!device) {
    return NextResponse.json({ error: "Device topilmadi" }, { status: 404 });
  }

  await markCommandExecuted(body.commandId, device.id);
  return NextResponse.json({ ok: true });
}
