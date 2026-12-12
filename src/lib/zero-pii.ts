import crypto from "crypto";
import { findActiveApprovedRecordsByImei, findApprovedImeiByHash, hashImeiSha256 } from "./store";

export { hashImeiSha256 };

export interface ZeroPiiCheckResult {
  imeiHash: string;
  hasActiveInstallment: boolean;
  isFlaggedRisk: boolean;
  riskCategory: "CLEAR" | "ACTIVE_INSTALLMENT" | "BLOCKED_OR_STOLEN";
  checkedAt: string;
  piiReturned: false;
  providerNote: string;
}

/** Sandbox keys — accepted only outside production. */
const SANDBOX_B2B_API_KEYS: Record<string, string> = {
  "ng-partner-a-sandbox-key": "Partner A (Sandbox)",
  "ng-partner-b-sandbox-key": "Partner B (Sandbox)",
  "ng-partner-c-sandbox-key": "Partner C (Sandbox)",
};

/** B2B_API_KEYS="key1=Partner One,key2=Partner Two" */
function configuredKeys(): Record<string, string> {
  const raw = process.env.B2B_API_KEYS ?? "";
  const entries = raw
    .split(",")
    .map((pair) => pair.split("="))
    .filter((p) => p.length === 2 && p[0].trim() && p[1].trim())
    .map(([k, v]) => [k.trim(), v.trim()] as const);
  const prod = process.env.NODE_ENV === "production";
  return { ...(prod ? {} : SANDBOX_B2B_API_KEYS), ...Object.fromEntries(entries) };
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

/** Returns the partner name for a valid key; anonymous sandbox access only outside production. */
export function resolveB2bPartner(apiKey: string | null): string | null {
  if (!apiKey) return process.env.NODE_ENV === "production" ? null : "Public Sandbox";
  const match = Object.entries(configuredKeys()).find(([k]) => safeEqual(k, apiKey));
  return match ? match[1] : null;
}

/**
 * Looks up approved records strictly by SHA-256 hash without returning
 * customer names, phone numbers, contract numbers, or store details.
 */
export async function checkZeroPiiByHash(imeiHashInput: string): Promise<ZeroPiiCheckResult> {
  const normalizedHash = imeiHashInput.trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(normalizedHash)) {
    throw new Error("INVALID_SHA256_HASH");
  }

  const { data: matchedImei } = await findApprovedImeiByHash(normalizedHash);
  const records = matchedImei ? (await findActiveApprovedRecordsByImei(matchedImei)).data : [];
  const hasDanger = records.some((r) => ["STOLEN", "LOST", "MDM_LOCKED"].includes(r.status));
  const hasInstallment = records.some((r) => r.status === "INSTALLMENT");

  const riskCategory: ZeroPiiCheckResult["riskCategory"] = hasDanger
    ? "BLOCKED_OR_STOLEN"
    : hasInstallment
      ? "ACTIVE_INSTALLMENT"
      : "CLEAR";

  return {
    imeiHash: normalizedHash,
    hasActiveInstallment: hasInstallment,
    isFlaggedRisk: hasDanger || hasInstallment,
    riskCategory,
    checkedAt: new Date().toISOString(),
    piiReturned: false,
    providerNote:
      riskCategory === "CLEAR"
        ? "No active installment or risk flag found for this SHA-256 hash."
        : "Zero-PII response: no customer name, phone, store, or contract details exposed.",
  };
}
