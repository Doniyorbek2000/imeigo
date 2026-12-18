import { validateImeiLuhn } from "./luhn";

export const REPORT_STATUSES = ["STOLEN", "LOST"] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const REPORT_LIMITS = { descriptionMin: 20, descriptionMax: 1000, phoneMinDigits: 9, caseMax: 60, nameMax: 80, modelMax: 80 } as const;

export type CommunityReportInput = {
  imei: string;
  status: ReportStatus;
  phone: string;
  extraPhone: string | null;
  description: string;
  caseNumber: string | null;
};

export type NoImeiReportInput = Omit<CommunityReportInput, "imei"> & { model: string; ownerName: string };

export type ReportError =
  | "INVALID_IMEI"
  | "INVALID_STATUS"
  | "INVALID_PHONE"
  | "INVALID_EXTRA_PHONE"
  | "INVALID_DESCRIPTION"
  | "INVALID_MODEL"
  | "INVALID_NAME"
  | "CONSENT_REQUIRED";

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const hasPhoneDigits = (v: string) => v.replace(/\D/g, "").length >= REPORT_LIMITS.phoneMinDigits;

/** The fields both forms share: status, contact numbers, story, police case, consent. */
function parseCommon(b: Record<string, unknown>): Omit<CommunityReportInput, "imei"> | { error: ReportError } {
  const status = str(b.status) as ReportStatus;
  if (!REPORT_STATUSES.includes(status)) return { error: "INVALID_STATUS" };

  const phone = str(b.phone).slice(0, 40);
  if (!hasPhoneDigits(phone)) return { error: "INVALID_PHONE" };
  // Optional second number to call if the phone turns up.
  const extraPhone = str(b.extraPhone).slice(0, 40) || null;
  if (extraPhone && !hasPhoneDigits(extraPhone)) return { error: "INVALID_EXTRA_PHONE" };

  const description = str(b.description);
  if (description.length < REPORT_LIMITS.descriptionMin || description.length > REPORT_LIMITS.descriptionMax) {
    return { error: "INVALID_DESCRIPTION" };
  }

  if (b.consent !== true) return { error: "CONSENT_REQUIRED" };

  const caseNumber = str(b.caseNumber).slice(0, REPORT_LIMITS.caseMax) || null;
  return { status, phone, extraPhone, description, caseNumber };
}

const asRecord = (body: unknown) => (body && typeof body === "object" ? body : {}) as Record<string, unknown>;

/** Validates a stolen/lost report. Untrusted JSON in, normalized fields or an error code out. */
export function parseCommunityReport(body: unknown): { data: CommunityReportInput } | { error: ReportError } {
  const b = asRecord(body);
  const luhn = validateImeiLuhn(str(b.imei));
  if (!luhn.isValid) return { error: "INVALID_IMEI" };
  const common = parseCommon(b);
  if ("error" in common) return common;
  return { data: { imei: luhn.normalized, ...common } };
}

/** Same report from someone who does not know the IMEI: the phone model and the owner's name instead. */
export function parseNoImeiReport(body: unknown): { data: NoImeiReportInput } | { error: ReportError } {
  const b = asRecord(body);
  const model = str(b.model).replace(/\s+/g, " ").slice(0, REPORT_LIMITS.modelMax);
  if (model.length < 2) return { error: "INVALID_MODEL" };
  const ownerName = str(b.ownerName).replace(/\s+/g, " ").slice(0, REPORT_LIMITS.nameMax);
  if (ownerName.length < 2) return { error: "INVALID_NAME" };
  const common = parseCommon(b);
  if ("error" in common) return common;
  return { data: { model, ownerName, ...common } };
}
