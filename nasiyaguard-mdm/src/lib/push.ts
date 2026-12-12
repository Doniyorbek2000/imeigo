/**
 * Push notification service — FCM (Android) va APNs (iOS)
 *
 * Ikkala platforma uchun silent push yuboradi. Faqat data payload (hech qanday
 * user-visible notification) — agent orqa fonda uyg'onadi va buyruqni bajaradi.
 *
 * Environment variables required:
 *   FIREBASE_SERVICE_ACCOUNT_JSON — FCM uchun (string JSON)
 *   APNS_KEY_PATH                 — APNs .p8 key fayl yo'li
 *   APNS_KEY_ID                   — Apple Developer key ID
 *   APNS_TEAM_ID                  — Apple Developer team ID
 *   APNS_BUNDLE_ID                — uz.nasiyaguard.ios-agent
 *   APNS_PRODUCTION               — "true" yoki "false"
 */

import type { StoredDevice, MdmCommandType } from "./store";
import type { ServiceAccount } from "firebase-admin/app";
import type { Message } from "firebase-admin/messaging";

// ─── Types ────────────────────────────────────────────────────────────────────

interface PushPayload {
  command: MdmCommandType;
  command_id: string;
  lock_message?: string;
}

// ─── FCM (Android) ────────────────────────────────────────────────────────────

let fcmInitialized = false;

async function initFcm() {
  if (fcmInitialized) return;
  if (!process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    console.warn("[push] FIREBASE_SERVICE_ACCOUNT_JSON not set — FCM disabled");
    return;
  }
  try {
    // Dynamically import firebase-admin (heavy dep, only load if needed)
    const admin = await import("firebase-admin");
    if (admin.apps.length === 0) {
      const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount as ServiceAccount),
      });
      console.info("[push] FCM initialized");
    }
    fcmInitialized = true;
  } catch (err) {
    console.error("[push] FCM init failed:", err);
  }
}

async function sendFcm(token: string, payload: PushPayload): Promise<void> {
  await initFcm();
  if (!fcmInitialized) return;

  const admin = await import("firebase-admin");
  const message: Message = {
    token,
    data: {
      command:      payload.command,
      command_id:   payload.command_id,
      lock_message: payload.lock_message ?? "",
    },
    android: {
      priority: "high", // Wake the app from Doze
    },
  };

  try {
    await admin.messaging().send(message);
    console.info("[push] FCM sent to:", token.slice(0, 16) + "...");
  } catch (err) {
    console.error("[push] FCM send failed:", err);
  }
}

// ─── APNs (iOS) ───────────────────────────────────────────────────────────────

let apnsProvider: any = null;

async function initApns() {
  if (apnsProvider) return;
  if (!process.env.APNS_KEY_PATH) {
    console.warn("[push] APNS_KEY_PATH not set — APNs disabled");
    return;
  }

  try {
    // Dynamically import node-apn (heavy dep)
    const apn = await import("node-apn");
    apnsProvider = new apn.Provider({
      token: {
        key: process.env.APNS_KEY_PATH,
        keyId: process.env.APNS_KEY_ID!,
        teamId: process.env.APNS_TEAM_ID!,
      },
      production: process.env.APNS_PRODUCTION === "true",
    });
    console.info("[push] APNs initialized");
  } catch (err) {
    console.error("[push] APNs init failed:", err);
  }
}

async function sendApns(deviceToken: string, payload: PushPayload): Promise<void> {
  await initApns();
  if (!apnsProvider) return;

  const apn = await import("node-apn");
  const notification = new apn.Notification();
  notification.payload = payload;
  notification.contentAvailable = true; // Silent push
  notification.topic = process.env.APNS_BUNDLE_ID!;

  try {
    const result = await apnsProvider.send(notification, deviceToken);
    if (result.failed.length > 0) {
      console.error("[push] APNs failed:", result.failed[0]?.response);
    } else {
      console.info("[push] APNs sent to:", deviceToken.slice(0, 16) + "...");
    }
  } catch (err) {
    console.error("[push] APNs send failed:", err);
  }
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Qurilmaga buyruq push yuboradi (platform avtomatik tanlanadi).
 *
 * @param device — target qurilma (fcmToken va platform kerak)
 * @param command — MDM buyruq turi
 * @param commandId — CommandLog.id (agent ack uchun)
 * @param lockMessage — LOCK uchun xabar (ixtiyoriy)
 */
export async function pushCommand(
  device: StoredDevice,
  command: MdmCommandType,
  commandId: string,
  lockMessage?: string
): Promise<void> {
  if (!device.fcmToken) {
    console.warn("[push] Device has no push token:", device.id);
    return;
  }

  const payload: PushPayload = {
    command,
    command_id: commandId,
    lock_message: lockMessage,
  };

  if (device.platform === "ANDROID") {
    await sendFcm(device.fcmToken, payload);
  } else if (device.platform === "IOS") {
    await sendApns(device.fcmToken, payload);
  } else {
    console.warn("[push] Unknown platform:", device.platform);
  }
}

/**
 * iOS uchun MDM nudge push (Apple MDM Protocol).
 * Hech qanday payload yo'q — faqat "wake up and poll /api/mdm/ios/command" signal.
 */
export async function pushMdmNudge(deviceToken: string): Promise<void> {
  await initApns();
  if (!apnsProvider) return;

  const apn = await import("node-apn");
  const notification = new apn.Notification();
  notification.mdm = deviceToken; // Special APNs MDM key
  notification.topic = process.env.APNS_BUNDLE_ID!;

  try {
    await apnsProvider.send(notification, deviceToken);
    console.info("[push] MDM nudge sent to:", deviceToken.slice(0, 16) + "...");
  } catch (err) {
    console.error("[push] MDM nudge failed:", err);
  }
}
