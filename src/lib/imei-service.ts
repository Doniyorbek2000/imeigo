import { validateImeiLuhn, LuhnValidationResult, parseOptionalSerial } from "./luhn";
import type { TacDeviceInfo } from "./device-name";
import { decodeTac } from "./tac-db";
import {
  findActiveApprovedRecordsByImei,
  findApprovedImeiBySerial,
  logImeiCheck,
  StoredImeiRecord,
} from "./store";
import { notifyStoreOfCheck } from "./partner-alerts";
import { isImeiOwnerRegistered } from "./owner";

/**
 * PAID_OFF = only closed credits on record (not "clean": other risks are not ruled out).
 * OVERDUE = the store MDM-locked the phone for missed payments: a credit problem, not theft.
 */
/** NOT_FOUND: no store record and no owner registration knows this IMEI (no data, not a clean bill). */
export type RiskVerdict = "NOT_FOUND" | "CLEAN" | "PAID_OFF" | "INSTALLMENT" | "OVERDUE" | "DANGER";

/**
 * What a buyer may see of a record. Proof links and submitter ids are admin-only for every source;
 * for a buyer's own report the phone and free-text story are too (they are the reporter's personal data).
 * A store's contact stays visible on purpose: buyers are meant to call the store.
 */
export function toPublicRecord(rec: StoredImeiRecord): StoredImeiRecord {
  const isCommunity = rec.sourceType === "COMMUNITY";
  return {
    ...rec,
    proofUrl: null,
    submittedById: null,
    contactInfo: isCommunity ? null : rec.contactInfo,
    description: isCommunity ? null : rec.description,
  };
}

export interface ImeiLookupResponse {
  valid: boolean;
  luhn: LuhnValidationResult;
  device: TacDeviceInfo;
  verdict: RiskVerdict;
  activeRecord: StoredImeiRecord | null;
  historyCount: number;
  paidOffHistoryCount: number;
  backend: "postgresql" | "demo";
  checkedAt: string;
  /** Set when the buyer searched by serial number; the lookup then ran on the record's IMEI. */
  matchedSerial?: string;
  /** A clean verdict backed by a store's "Sotdim" (sold) record: who sold it and when. */
  soldBy?: { storeName: string; date: string } | null;
  /** An owner registered this phone in the app (no owner details are exposed). */
  ownerRegistered?: boolean;
}

export type SerialLookupResult =
  | { kind: "invalid" }
  | { kind: "not_found"; serial: string }
  | { kind: "found"; response: ImeiLookupResponse };

/**
 * Serial search resolves to the IMEI an approved store recorded, then reuses the IMEI engine,
 * so a phone with a rewritten IMEI is still found by the serial on its box.
 */
export async function lookupSerial(
  rawSerial: string,
  options?: Parameters<typeof lookupImei>[1]
): Promise<SerialLookupResult> {
  const serial = parseOptionalSerial(rawSerial);
  if (serial === null || serial === "invalid") return { kind: "invalid" };
  const { data: imei } = await findApprovedImeiBySerial(serial);
  if (!imei) return { kind: "not_found", serial };
  const response = await lookupImei(imei, options);
  return { kind: "found", response: { ...response, matchedSerial: serial } };
}

const DANGER_STATUSES = new Set(["STOLEN", "LOST"]);

/**
 * Shared IMEI lookup engine used by both the Next.js Web API and Telegram Bot.
 */
export async function lookupImei(
  rawImei: string,
  options?: {
    channel?: "WEB" | "TELEGRAM" | "PARTNER_API";
    telegramUser?: string | null;
  }
): Promise<ImeiLookupResponse> {
  const luhn = validateImeiLuhn(rawImei);
  const device = decodeTac(luhn.normalized || rawImei);
  const channel = options?.channel ?? "WEB";

  if (!luhn.isValid) {
    await logImeiCheck({
      imei: luhn.normalized || rawImei,
      tac: luhn.tac,
      luhnValid: false,
      resultStatus: "INVALID_LUHN",
      channel,
      telegramUser: options?.telegramUser,
      imeiRecordId: null,
    });

    return {
      valid: false,
      luhn,
      device,
      verdict: "CLEAN",
      activeRecord: null,
      historyCount: 0,
      paidOffHistoryCount: 0,
      backend: "demo",
      checkedAt: new Date().toISOString(),
    };
  }

  const { data: records, backend } = await findActiveApprovedRecordsByImei(
    luhn.normalized
  );

  // Worst flag wins: theft/loss, then overdue (MDM-locked), then active installment. PAID_OFF / CLEAN are history only.
  const dangerRecord = records.find((r) => DANGER_STATUSES.has(r.status));
  const overdueRecord = records.find((r) => r.status === "MDM_LOCKED");
  const installmentRecord = records.find((r) => r.status === "INSTALLMENT");
  const paidOffCount = records.filter((r) => r.status === "PAID_OFF").length;
  // A store's "Sotdim": a CLEAN record from a partner (records come newest first).
  const soldRecord = records.find((r) => r.status === "CLEAN" && r.sourceType === "PARTNER" && r.storeName);

  const activeRecord = dangerRecord ?? overdueRecord ?? installmentRecord ?? null;
  let verdict: RiskVerdict = "CLEAN";
  if (dangerRecord) {
    verdict = "DANGER";
  } else if (overdueRecord) {
    verdict = "OVERDUE";
  } else if (installmentRecord) {
    verdict = "INSTALLMENT";
  } else if (records.some((r) => r.status === "PAID_OFF")) {
    verdict = "PAID_OFF";
  }
  const ownerRegistered = await isImeiOwnerRegistered(luhn.normalized);
  if (!records.length && !ownerRegistered) verdict = "NOT_FOUND";

  await logImeiCheck({
    imei: luhn.normalized,
    tac: luhn.tac,
    luhnValid: true,
    resultStatus: activeRecord ? activeRecord.status : verdict === "NOT_FOUND" ? "NOT_FOUND" : "CLEAN",
    channel,
    telegramUser: options?.telegramUser,
    imeiRecordId: activeRecord?.id ?? null,
  });

  // Fire-and-forget: the buyer's answer must not wait on Telegram.
  if (activeRecord) void notifyStoreOfCheck(activeRecord);

  return {
    valid: true,
    luhn,
    device,
    verdict,
    activeRecord: activeRecord ? toPublicRecord(activeRecord) : null,
    historyCount: records.length,
    paidOffHistoryCount: paidOffCount,
    backend,
    checkedAt: new Date().toISOString(),
    soldBy: verdict === "CLEAN" && soldRecord ? { storeName: soldRecord.storeName as string, date: soldRecord.reportedDate } : null,
    ownerRegistered,
  };
}
