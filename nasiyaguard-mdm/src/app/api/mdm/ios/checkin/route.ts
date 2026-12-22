/**
 * iOS MDM Check-In Endpoint
 * Apple MDM Protocol — receives lifecycle events from supervised iOS devices.
 *
 * Request: application/x-www-form-urlencoded (Apple spec) OR JSON (our iOS agent).
 * Headers: MDM-Signature (device certificate chain, skipped in demo mode).
 *
 * Message types handled:
 *   Authenticate   — device presents UDID after profile install
 *   TokenUpdate    — device sends its APNs push token (critical: needed to send commands)
 *   CheckOut       — device removes the MDM profile
 *
 * Production note:
 *   Full Apple MDM requires client-certificate mutual TLS and APNs certificate.
 *   This endpoint handles the JSON protocol layer; TLS termination is at the
 *   reverse proxy (nginx/Caddy). Set APNS_* env vars for production push.
 */

import { NextRequest, NextResponse } from "next/server";
import { findDeviceByEnrollmentCode, findDeviceByImei } from "@/lib/store";
import { withDb, writeDemoDb } from "@/lib/store";
import { prisma } from "@/lib/prisma";

// ─── Types ────────────────────────────────────────────────────────────────────

interface CheckInBody {
  /** Apple MDM message type */
  MessageType: "Authenticate" | "TokenUpdate" | "CheckOut" | string;
  /** Device UDID (Apple's permanent identifier) */
  UDID?: string;
  /** APNs push token (hex-encoded) — only in TokenUpdate */
  Token?: string;
  /** Our custom enrollment code passed in the .mobileconfig */
  EnrollmentCode?: string;
  /** Topic from Apple MDM certificate */
  Topic?: string;
  /** Whether the device is supervised */
  AwaitingConfiguration?: boolean;
}

export async function POST(req: NextRequest) {
  let body: CheckInBody;

  // Accept both Apple plist (XML) and our JSON format
  const contentType = req.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    body = (await req.json().catch(() => ({}))) as CheckInBody;
  } else {
    // Apple sends a plist. For the prototype we also accept our own JSON agent
    // calling with application/x-apple-aspen-config-compatible.
    // Full plist parsing would require a plist library.
    // In production add: npm i plist
    try {
      const text = await req.text();
      // Minimal extraction for TokenUpdate (most critical message)
      const udid   = text.match(/<key>UDID<\/key>\s*<string>([^<]+)/)?.[1];
      const token  = text.match(/<key>Token<\/key>\s*<data>([^<]+)/)?.[1];
      const msgType = text.match(/<key>MessageType<\/key>\s*<string>([^<]+)/)?.[1];
      const enrollCode = text.match(/<key>EnrollmentCode<\/key>\s*<string>([^<]+)/)?.[1];
      body = {
        MessageType: msgType ?? "Unknown",
        UDID: udid,
        Token: token,
        EnrollmentCode: enrollCode,
      };
    } catch {
      return new NextResponse("", { status: 400 });
    }
  }

  console.info("[mdm/ios/checkin] MessageType:", body.MessageType, "UDID:", body.UDID);

  switch (body.MessageType) {
    case "Authenticate":
      return handleAuthenticate(body);

    case "TokenUpdate":
      return handleTokenUpdate(body);

    case "CheckOut":
      return handleCheckOut(body);

    default:
      // Unknown message type — acknowledge without error (Apple spec)
      return new NextResponse("", { status: 200 });
  }
}

// ─── Authenticate ─────────────────────────────────────────────────────────────

async function handleAuthenticate(body: CheckInBody): Promise<NextResponse> {
  // Device is confirming it received the MDM profile.
  // We just log it; APNs token comes in TokenUpdate.
  const code = body.EnrollmentCode ?? body.UDID;
  if (code) {
    const device = code.startsWith("ENC-")
      ? await findDeviceByEnrollmentCode(code)
      : null;
    console.info("[mdm/ios/checkin] Authenticate — device:", device?.id ?? "unknown");
  }
  // Apple expects an empty 200
  return new NextResponse("", { status: 200 });
}

// ─── TokenUpdate ──────────────────────────────────────────────────────────────

async function handleTokenUpdate(body: CheckInBody): Promise<NextResponse> {
  if (!body.Token) {
    return new NextResponse("", { status: 200 });
  }

  // Store the APNs device token so we can send MDM commands later
  const enrollmentCode = body.EnrollmentCode;
  if (!enrollmentCode) {
    console.warn("[mdm/ios/checkin] TokenUpdate without EnrollmentCode — cannot bind");
    return new NextResponse("", { status: 200 });
  }

  const device = await findDeviceByEnrollmentCode(enrollmentCode);
  if (!device) {
    // The enrollment code is a device credential: never log it.
    console.warn("[mdm/ios/checkin] TokenUpdate — no device for the given enrollment code");
    return new NextResponse("", { status: 200 });
  }

  // Store APNs token in fcmToken field (dual-purpose: FCM for Android, APNs for iOS)
  await withDb(
    async () => {
      await prisma.device.update({
        where: { id: device.id },
        data: {
          fcmToken: body.Token!,
          lastSeen: new Date(),
        },
      });
    },
    (db) => {
      const idx = db.devices.findIndex((d) => d.id === device.id);
      if (idx !== -1) {
        db.devices[idx] = {
          ...db.devices[idx],
          fcmToken: body.Token!,
          lastSeen: new Date().toISOString(),
        };
        writeDemoDb(db);
      }
    }
  );

  console.info("[mdm/ios/checkin] APNs token saved for device:", device.id);
  return new NextResponse("", { status: 200 });
}

// ─── CheckOut ─────────────────────────────────────────────────────────────────

async function handleCheckOut(body: CheckInBody): Promise<NextResponse> {
  // Device removed the MDM profile — clear the push token
  const enrollmentCode = body.EnrollmentCode;
  if (enrollmentCode) {
    const device = await findDeviceByEnrollmentCode(enrollmentCode);
    if (device) {
      await withDb(
        async () => {
          await prisma.device.update({
            where: { id: device.id },
            data: { fcmToken: null },
          });
        },
        (db) => {
          const idx = db.devices.findIndex((d) => d.id === device.id);
          if (idx !== -1) {
            db.devices[idx] = { ...db.devices[idx], fcmToken: null };
            writeDemoDb(db);
          }
        }
      );
      console.info("[mdm/ios/checkin] Device checked out:", device.id);
    }
  }
  return new NextResponse("", { status: 200 });
}
