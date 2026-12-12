/**
 * Validation for the super admin's "add store" form: a store plus its STORE_ADMIN login.
 * Pure (no DB), so the API route and the tests share one set of rules.
 */
import * as crypto from "crypto";

export const MIN_STORE_PASSWORD = 10;
const GENERATED_PASSWORD_LENGTH = 12;
const MAX_TEXT = 80;
const MAX_CREDITS = 100_000;
const DEFAULT_CITY = "Toshkent";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface NewStoreInput {
  name: string;
  ownerName: string;
  phone: string;
  city: string;
  licenseCredits: number;
  email: string;
  password: string;
}

export type ParsedNewStore =
  | { ok: true; value: NewStoreInput; generatedPassword: boolean }
  | { ok: false; error: string };

function text(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

/** "90 123 45 67", "+998 (90) 123-45-67" → "+998901234567"; anything else → null. */
export function normalizeUzPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 9) return `+998${digits}`;
  if (digits.length === 12 && digits.startsWith("998")) return `+${digits}`;
  return null;
}

/** Readable random password without look-alike characters (0/O, 1/l/I). */
export function generateStorePassword(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const bytes = crypto.randomBytes(GENERATED_PASSWORD_LENGTH);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

/**
 * selfSignup: the store registers itself — it must pick its own password and gets no credits
 * (the super admin grants them when verifying the store).
 */
export function parseNewStoreInput(body: unknown, { selfSignup = false }: { selfSignup?: boolean } = {}): ParsedNewStore {
  if (!body || typeof body !== "object") return { ok: false, error: "So'rov noto'g'ri" };
  const b = body as Record<string, unknown>;

  const name = text(b.name);
  if (name.length < 2 || name.length > MAX_TEXT) return { ok: false, error: "Do'kon nomi 2–80 belgi bo'lsin" };

  const ownerName = text(b.ownerName);
  if (ownerName.length < 2 || ownerName.length > MAX_TEXT) return { ok: false, error: "Do'kon egasi ismi 2–80 belgi bo'lsin" };

  const phone = normalizeUzPhone(text(b.phone));
  if (!phone) return { ok: false, error: "Telefon raqam noto'g'ri (masalan: 90 123 45 67)" };

  const city = text(b.city).slice(0, MAX_TEXT) || DEFAULT_CITY;

  const creditsRaw = selfSignup ? "0" : text(String(b.credits ?? "")) || "0";
  const licenseCredits = Number(creditsRaw);
  if (!Number.isInteger(licenseCredits) || licenseCredits < 0 || licenseCredits > MAX_CREDITS) {
    return { ok: false, error: "Kredit 0 yoki undan katta butun son bo'lsin" };
  }

  const email = text(b.email).toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 120) return { ok: false, error: "Login email noto'g'ri" };

  const givenPassword = typeof b.password === "string" ? b.password : "";
  if ((selfSignup || givenPassword) && givenPassword.length < MIN_STORE_PASSWORD) {
    if (selfSignup) return { ok: false, error: `Parol kamida ${MIN_STORE_PASSWORD} belgi bo'lsin` };
    return { ok: false, error: `Parol kamida ${MIN_STORE_PASSWORD} belgi bo'lsin (yoki bo'sh qoldiring)` };
  }
  const password = givenPassword || generateStorePassword();

  return {
    ok: true,
    value: { name, ownerName, phone, city, licenseCredits, email, password },
    generatedPassword: !givenPassword,
  };
}
