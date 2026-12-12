/**
 * Pushes MDM device credit status to the public IMEI registry (the IMEI check site),
 * so a buyer who checks the IMEI sees "on installment" the moment a store enrolls it.
 * Only IMEI, device serial, status, model and the store's business contact are sent — never customer PII.
 */

export type RegistryStatus = "INSTALLMENT" | "MDM_LOCKED" | "PAID_OFF";

export function toRegistryStatus(
  deviceStatus: "ACTIVE" | "WARNING" | "LOCKED" | "PAID_OFF"
): RegistryStatus {
  if (deviceStatus === "PAID_OFF") return "PAID_OFF";
  if (deviceStatus === "LOCKED") return "MDM_LOCKED";
  return "INSTALLMENT";
}

export interface RegistrySyncInput {
  imei: string;
  imei2?: string | null;
  serialNumber?: string | null; // hardware serial: lets buyers find the phone even if the IMEI was rewritten
  model: string;
  status: "ACTIVE" | "WARNING" | "LOCKED" | "PAID_OFF";
  storeName: string;
  storePhone: string;
  externalRef: string; // MDM device id — lets the registry update the same record
}

const SYNC_TIMEOUT_MS = 4_000;

export async function syncToImeiRegistry(
  input: RegistrySyncInput
): Promise<"SYNCED" | "DISABLED" | "FAILED"> {
  const baseUrl = process.env.IMEI_REGISTRY_URL?.trim();
  const apiKey = process.env.IMEI_REGISTRY_API_KEY?.trim();
  if (!baseUrl || !apiKey) return "DISABLED";

  try {
    const res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/v1/registry/sync`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": apiKey },
      body: JSON.stringify({
        imei: input.imei,
        imei2: input.imei2 ?? undefined,
        serialNumber: input.serialNumber || undefined,
        model: input.model,
        status: toRegistryStatus(input.status),
        storeName: input.storeName,
        storePhone: input.storePhone,
        externalRef: input.externalRef,
      }),
      signal: AbortSignal.timeout(SYNC_TIMEOUT_MS),
    });
    if (!res.ok) {
      console.error("[registry-sync] HTTP", res.status, await res.text().catch(() => ""));
      return "FAILED";
    }
    return "SYNCED";
  } catch (err) {
    // The caller marks the device registrySynced=false; retryPendingSyncs() pushes it again later.
    console.error("[registry-sync]", err);
    return "FAILED";
  }
}

/** The store deleted the device: hide its record from the public IMEI check. */
export async function withdrawFromImeiRegistry(
  externalRef: string
): Promise<"SYNCED" | "DISABLED" | "FAILED"> {
  const baseUrl = process.env.IMEI_REGISTRY_URL?.trim();
  const apiKey = process.env.IMEI_REGISTRY_API_KEY?.trim();
  if (!baseUrl || !apiKey) return "DISABLED";

  try {
    const res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/v1/registry/sync`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json", "x-api-key": apiKey },
      body: JSON.stringify({ externalRef }),
      signal: AbortSignal.timeout(SYNC_TIMEOUT_MS),
    });
    if (!res.ok) {
      console.error("[registry-sync] withdraw HTTP", res.status, await res.text().catch(() => ""));
      return "FAILED";
    }
    return "SYNCED";
  } catch (err) {
    console.error("[registry-sync] withdraw", err);
    return "FAILED";
  }
}
