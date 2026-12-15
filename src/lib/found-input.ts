import { FOUND_LIMITS } from "./found-limits";
import { validateImeiLuhn } from "./luhn";

export type FoundInputError = "INVALID_IMEI";

export interface FoundInput {
  imei: string;
  message: string | null;
}

/**
 * Validates the "I found a phone" form. Untrusted JSON in, normalized fields or an error code out.
 * The finder types no contact (user's choice, 2026-12-15): a signed-in finder's account is attached by the route.
 */
export function parseFoundInput(body: unknown): { data: FoundInput } | { error: FoundInputError } {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

  const luhn = validateImeiLuhn(str(b.imei));
  if (!luhn.isValid) return { error: "INVALID_IMEI" };

  const message = str(b.message).slice(0, FOUND_LIMITS.messageMax) || null;
  return { data: { imei: luhn.normalized, message } };
}
