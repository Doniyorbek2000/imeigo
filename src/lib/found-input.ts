import { FOUND_LIMITS } from "./found-limits";
import { validateImeiLuhn } from "./luhn";

export type FoundInputError = "INVALID_IMEI" | "INVALID_NAME" | "INVALID_PHONE" | "CONSENT_REQUIRED";

export interface FoundInput {
  imei: string;
  finderName: string;
  finderPhone: string;
  message: string | null;
}

const PHONE_MIN_DIGITS = 9;

/** Validates the "I found a phone" form. Untrusted JSON in, normalized fields or an error code out. */
export function parseFoundInput(body: unknown): { data: FoundInput } | { error: FoundInputError } {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

  const luhn = validateImeiLuhn(str(b.imei));
  if (!luhn.isValid) return { error: "INVALID_IMEI" };

  const finderName = str(b.name).slice(0, FOUND_LIMITS.nameMax);
  if (finderName.length < 2) return { error: "INVALID_NAME" };

  const finderPhone = str(b.phone).slice(0, 40);
  if (finderPhone.replace(/\D/g, "").length < PHONE_MIN_DIGITS) return { error: "INVALID_PHONE" };

  // The finder's number goes to the owner: only with their explicit consent.
  if (b.consent !== true) return { error: "CONSENT_REQUIRED" };

  const message = str(b.message).slice(0, FOUND_LIMITS.messageMax) || null;
  return { data: { imei: luhn.normalized, finderName, finderPhone, message } };
}
