/**
 * NasiyaGuard MDM — Android Enterprise Device Owner provisioning QR generator
 */

import QRCode from "qrcode";

export interface ProvisioningConfig {
  serverUrl: string;
  storeId: string;
  enrollmentCode: string;
  apkUrl?: string;
  apkChecksum?: string;
}

export interface ProvisioningQrResult {
  json: Record<string, unknown>;
  qrBase64: string;
}

const DEVICE_ADMIN_COMPONENT =
  "uz.nasiyaguard.agent/.receiver.MyDeviceAdminReceiver";
const DEFAULT_APK_URL =
  "https://releases.nasiyaguard.uz/agent/nasiyaguard-agent-latest.apk";
// Placeholder: Android refuses to install the agent until ANDROID_AGENT_SIGNATURE_CHECKSUM is set.
const DEFAULT_APK_CHECKSUM =
  "sha256:0000000000000000000000000000000000000000000000000000000000000000";

/**
 * Generates an Android Enterprise Device Owner provisioning JSON payload
 * and encodes it as a QR code (base64 PNG).
 *
 * The shop seller scans this QR on a freshly reset Android device
 * during the "Welcome" setup screen to auto-install the MDM agent.
 */
export async function generateProvisioningQr(
  config: ProvisioningConfig
): Promise<ProvisioningQrResult> {
  const json: Record<string, unknown> = {
    "android.app.extra.PROVISIONING_DEVICE_ADMIN_COMPONENT_NAME":
      DEVICE_ADMIN_COMPONENT,
    "android.app.extra.PROVISIONING_DEVICE_ADMIN_PACKAGE_DOWNLOAD_LOCATION":
      config.apkUrl ?? DEFAULT_APK_URL,
    "android.app.extra.PROVISIONING_DEVICE_ADMIN_SIGNATURE_CHECKSUM":
      config.apkChecksum ?? DEFAULT_APK_CHECKSUM,
    "android.app.extra.PROVISIONING_SKIP_ENCRYPTION": false,
    "android.app.extra.PROVISIONING_WIFI_SSID": "",
    "android.app.extra.PROVISIONING_ADMIN_EXTRAS_BUNDLE": {
      "server_url": config.serverUrl,
      "store_id": config.storeId,
      "enrollment_code": config.enrollmentCode,
    },
  };

  const jsonString = JSON.stringify(json);
  const qrBase64 = await QRCode.toDataURL(jsonString, {
    errorCorrectionLevel: "M",
    margin: 2,
    width: 400,
  });

  return { json, qrBase64 };
}

/**
 * Alternative: ADB command string for direct provisioning during development
 */
export function buildAdbProvisioningCommand(config: ProvisioningConfig): string {
  const extras = encodeURIComponent(
    JSON.stringify({
      server_url: config.serverUrl,
      store_id: config.storeId,
      enrollment_code: config.enrollmentCode,
    })
  );
  return `adb shell dpm set-device-owner ${DEVICE_ADMIN_COMPONENT}`;
}
