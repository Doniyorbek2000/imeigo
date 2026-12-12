export interface LuhnValidationResult {
  raw: string;
  normalized: string;
  isLengthValid: boolean;
  isNumeric: boolean;
  isLuhnValid: boolean;
  isValid: boolean;
  expectedCheckDigit: number | null;
  actualCheckDigit: number | null;
  tac: string | null;
}

/**
 * Strips whitespace, dashes, and common separators from an IMEI string.
 */
export function normalizeImei(input: string): string {
  return input.replace(/[\s\-._/]/g, "").trim();
}

/**
 * Computes the Luhn check digit (15th digit) for a 14-digit IMEI prefix.
 */
export function computeImeiCheckDigit(first14: string): number {
  if (!/^\d{14}$/.test(first14)) {
    throw new Error("Expected exactly 14 numeric digits to compute IMEI check digit.");
  }

  let sum = 0;
  for (let i = 0; i < 14; i++) {
    let digit = Number(first14[i]);
    // Standard IMEI Luhn doubles every second digit (1-indexed even positions: i = 1, 3, 5, ..., 13)
    if (i % 2 === 1) {
      digit *= 2;
      if (digit > 9) {
        digit = Math.floor(digit / 10) + (digit % 10);
      }
    }
    sum += digit;
  }

  return (10 - (sum % 10)) % 10;
}

/**
 * Builds a valid 15-digit IMEI from an 8-digit TAC + 6-digit serial (14 digits total).
 */
export function buildValidImei(first14: string): string {
  const clean = normalizeImei(first14);
  const checkDigit = computeImeiCheckDigit(clean);
  return `${clean}${checkDigit}`;
}

/**
 * Validates an IMEI using format checks (15 digits) and the Luhn checksum algorithm.
 */
export function validateImeiLuhn(input: string): LuhnValidationResult {
  const normalized = normalizeImei(input);
  const isNumeric = /^\d+$/.test(normalized);
  const isLengthValid = normalized.length === 15;

  if (!isNumeric || !isLengthValid) {
    return {
      raw: input,
      normalized,
      isLengthValid,
      isNumeric,
      isLuhnValid: false,
      isValid: false,
      expectedCheckDigit: null,
      actualCheckDigit: null,
      tac: isNumeric && normalized.length >= 8 ? normalized.slice(0, 8) : null,
    };
  }

  const first14 = normalized.slice(0, 14);
  const actualCheckDigit = Number(normalized[14]);
  const expectedCheckDigit = computeImeiCheckDigit(first14);
  const isLuhnValid = actualCheckDigit === expectedCheckDigit;

  return {
    raw: input,
    normalized,
    isLengthValid: true,
    isNumeric: true,
    isLuhnValid,
    isValid: isLuhnValid,
    expectedCheckDigit,
    actualCheckDigit,
    tac: normalized.slice(0, 8),
  };
}

/**
 * Optional second-slot IMEI. Empty means "none" (null); otherwise it must pass Luhn
 * and differ from the primary IMEI, else "invalid".
 */
export function parseOptionalImei2(input: unknown, primary: string): string | null | "invalid" {
  const raw = typeof input === "string" ? input.trim() : "";
  if (!raw) return null;
  const luhn = validateImeiLuhn(raw);
  return luhn.isValid && luhn.normalized !== primary ? luhn.normalized : "invalid";
}

const SERIAL_PATTERN = /^[A-Z0-9]{5,20}$/;

/**
 * Device serial number (box / Settings > About). Spaces and dashes are dropped and
 * letters uppercased. Empty means "none" (null); anything outside A-Z0-9 {5,20} is "invalid".
 */
export function parseOptionalSerial(input: unknown): string | null | "invalid" {
  const raw = typeof input === "string" ? input.replace(/[\s-]/g, "").toUpperCase() : "";
  if (!raw) return null;
  return SERIAL_PATTERN.test(raw) ? raw : "invalid";
}
