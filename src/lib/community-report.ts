import { validateImeiLuhn } from "./luhn";

export const REPORT_STATUSES = ["STOLEN", "LOST"] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const REPORT_LIMITS = { descriptionMin: 20, descriptionMax: 1000, phoneMinDigits: 9, caseMax: 60 } as const;

export type CommunityReportInput = {
  imei: string;
  status: ReportStatus;
  phone: string;
  description: string;
  caseNumber: string | null;
};

export type ReportError = "INVALID_IMEI" | "INVALID_STATUS" | "INVALID_PHONE" | "INVALID_DESCRIPTION" | "CONSENT_REQUIRED";

/** Validates a buyer's stolen/lost report. Untrusted JSON in, normalized fields or an error code out. */
export function parseCommunityReport(body: unknown): { data: CommunityReportInput } | { error: ReportError } {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

  const luhn = validateImeiLuhn(str(b.imei));
  if (!luhn.isValid) return { error: "INVALID_IMEI" };

  const status = str(b.status) as ReportStatus;
  if (!REPORT_STATUSES.includes(status)) return { error: "INVALID_STATUS" };

  const phone = str(b.phone).slice(0, 40);
  if (phone.replace(/\D/g, "").length < REPORT_LIMITS.phoneMinDigits) return { error: "INVALID_PHONE" };

  const description = str(b.description);
  if (description.length < REPORT_LIMITS.descriptionMin || description.length > REPORT_LIMITS.descriptionMax) {
    return { error: "INVALID_DESCRIPTION" };
  }

  if (b.consent !== true) return { error: "CONSENT_REQUIRED" };

  const caseNumber = str(b.caseNumber).slice(0, REPORT_LIMITS.caseMax) || null;
  return { data: { imei: luhn.normalized, status, phone, description, caseNumber } };
}
