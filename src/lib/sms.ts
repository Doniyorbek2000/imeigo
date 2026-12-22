/**
 * Eskiz.uz SMS gateway (https://notify.eskiz.uz/api).
 * Env: ESKIZ_EMAIL, ESKIZ_PASSWORD, optional ESKIZ_FROM (default "4546").
 * Eskiz only delivers texts matching a template approved in its cabinet, so the OTP text is configurable
 * (ESKIZ_SMS_TEMPLATE, with {code}) to match whatever wording moderation approved.
 */
const ESKIZ_API = "https://notify.eskiz.uz/api";
const REQUEST_TIMEOUT_MS = 10_000;
// The text Eskiz approved on 2026-12-10 (template id 103623); a different wording is not delivered.
const DEFAULT_TEMPLATE = "Kodni hech kimga bermang! IMEI Go ilovasiga kirish uchun tasdiqlash kodi: {code}";

let cachedToken: string | null = null;

export class SmsUnavailableError extends Error {}

export function isSmsConfigured(): boolean {
  return Boolean(process.env.ESKIZ_EMAIL && process.env.ESKIZ_PASSWORD);
}

// Submitted to Eskiz on 2026-12-18, exact wording: the generic text says "tell no one", but here the code is meant
// to be told to the seller / new owner. Sent only once ESKIZ_PURPOSE_TEMPLATES=1 (set after approval).
const PURPOSE_TEMPLATES = {
  HANDOVER:
    "IMEGO: telefonni nomingizga rasmiylashtirish kodi: {code}. Kodni faqat telefonni sotib olayotgan do'kon sotuvchisiga ayting",
  TRANSFER:
    "IMEGO: telefoningizni boshqa egaga o'tkazish kodi: {code}. Agar siz o'tkazmayotgan bo'lsangiz, kodni hech kimga bermang",
} as const;

export function otpMessage(code: string, purpose?: keyof typeof PURPOSE_TEMPLATES): string {
  const template =
    purpose && process.env.ESKIZ_PURPOSE_TEMPLATES === "1"
      ? PURPOSE_TEMPLATES[purpose]
      : process.env.ESKIZ_SMS_TEMPLATE || DEFAULT_TEMPLATE;
  return template.replace("{code}", code);
}

// To submit to Eskiz (2026-12-22): goes to the owner's second SIM when someone reports their lost phone found.
// Sent only once ESKIZ_FOUND_TEMPLATE=1 (set after approval); until then the admins get the report instead.
const FOUND_TEMPLATE = "IMEGO: yo'qolgan telefoningizni topgan odam siz bilan bog'lanmoqchi. Uning raqami: {phone}";

/** The "your phone was found" SMS, or null while its template is not approved yet. `phone` is "+998…". */
export function foundSmsMessage(phone: string): string | null {
  return process.env.ESKIZ_FOUND_TEMPLATE === "1" ? FOUND_TEMPLATE.replace("{phone}", phone) : null;
}

async function login(): Promise<string> {
  const form = new FormData();
  form.set("email", process.env.ESKIZ_EMAIL ?? "");
  form.set("password", process.env.ESKIZ_PASSWORD ?? "");
  const res = await fetch(`${ESKIZ_API}/auth/login`, {
    method: "POST",
    body: form,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  const data = (await res.json().catch(() => null)) as { data?: { token?: string } } | null;
  const token = data?.data?.token;
  if (!res.ok || !token) throw new SmsUnavailableError(`Eskiz login failed: HTTP ${res.status}`);
  cachedToken = token;
  return token;
}

async function postSms(token: string, phone12: string, message: string): Promise<Response> {
  const form = new FormData();
  form.set("mobile_phone", phone12);
  form.set("message", message);
  form.set("from", process.env.ESKIZ_FROM || "4546");
  return fetch(`${ESKIZ_API}/message/sms/send`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
}

/** Sends one SMS to a 998XXXXXXXXX number. Throws SmsUnavailableError when it could not be handed to Eskiz. */
export async function sendSms(phone12: string, message: string): Promise<void> {
  if (!isSmsConfigured()) {
    if (process.env.NODE_ENV === "production") throw new SmsUnavailableError("ESKIZ_EMAIL/ESKIZ_PASSWORD not set");
    console.info(`[sms:dev] to ${phone12}: ${message}`); // local dev without Eskiz: read the code from the server log
    return;
  }
  try {
    let res = await postSms(cachedToken ?? (await login()), phone12, message);
    if (res.status === 401) res = await postSms(await login(), phone12, message); // token expires after ~30 days
    if (!res.ok) {
      const body = (await res.text().catch(() => "")).slice(0, 200);
      throw new SmsUnavailableError(`Eskiz send failed: HTTP ${res.status} ${body}`);
    }
  } catch (error) {
    if (error instanceof SmsUnavailableError) throw error;
    throw new SmsUnavailableError(`Eskiz unreachable: ${error instanceof Error ? error.message : String(error)}`);
  }
}
