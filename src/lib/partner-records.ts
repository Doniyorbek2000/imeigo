import { parseOptionalImei2, parseOptionalSerial, validateImeiLuhn } from "./luhn";
import type { SeedImeiStatus } from "./seed-data";
import { createImeiReport, hasOpenStoreRecord, type StoredImeiRecord, type StoredPartnerStore } from "./store";
import { decodeTac } from "./tac-db";
import { chargeForRecord, refundCharge } from "./wallet";

export interface PartnerEntry {
  imei: string;
  imei2?: string;
  serialNumber?: string;
  contractNumber?: string;
  description?: string;
}

export type PartnerEntryResult = { record: StoredImeiRecord } | { error: string };

/**
 * One store-entered record, validated (Luhn IMEI, optional IMEI2/serial). Records of a store that is
 * not verified yet wait for admin approval. Shared by /api/partner/records and the Telegram bot.
 */
export async function addPartnerRecord(
  store: StoredPartnerStore,
  submittedById: string,
  entry: PartnerEntry,
  status: SeedImeiStatus,
): Promise<PartnerEntryResult> {
  const luhn = validateImeiLuhn(typeof entry?.imei === "string" ? entry.imei : "");
  if (!luhn.isValid) return { error: "Invalid 15-digit Luhn IMEI" };
  const imei2 = parseOptionalImei2(entry.imei2, luhn.normalized);
  if (imei2 === "invalid") return { error: "Invalid IMEI2 (Luhn, or same as IMEI1)" };
  const serialNumber = parseOptionalSerial(entry.serialNumber);
  if (serialNumber === "invalid") return { error: "Invalid serial number (5-20 letters/digits)" };
  // Checked before charging: a repeated IMEI would bill twice and keep the phone flagged after one payoff.
  const imeis = imei2 ? [luhn.normalized, imei2] : [luhn.normalized];
  if (await hasOpenStoreRecord(store.id, imeis)) return { error: "DUPLICATE" };

  // Paid from the store owner's wallet before the record exists; given back if creating it fails.
  const charge = await chargeForRecord(store.userId, "PARTNER", `Yozuv: ${luhn.normalized}`);
  if ("error" in charge) return { error: "INSUFFICIENT_FUNDS" };

  const tacInfo = decodeTac(luhn.normalized);
  try {
    return { record: await createPartnerImeiRecord(store, submittedById, entry, status, luhn.normalized, imei2, serialNumber, tacInfo) };
  } catch (err) {
    await refundCharge(store.userId, charge.charged, `Qaytarildi: ${luhn.normalized}`);
    throw err;
  }
}

async function createPartnerImeiRecord(
  store: StoredPartnerStore,
  submittedById: string,
  entry: PartnerEntry,
  status: SeedImeiStatus,
  imei: string,
  imei2: string | null,
  serialNumber: string | null,
  tacInfo: ReturnType<typeof decodeTac>,
): Promise<StoredImeiRecord> {
  const { data: record } = await createImeiReport({
    imei,
    imei2,
    serialNumber,
    tac: tacInfo.tac,
    brand: tacInfo.brand,
    model: tacInfo.model,
    status,
    moderationStatus: store.verified ? "APPROVED" : "PENDING",
    sourceType: "PARTNER",
    storeName: store.storeName,
    contactInfo: store.phone,
    description: entry.description?.trim() || `${store.storeName} tomonidan kiritilgan qurilma.`,
    proofUrl: null,
    contractNumber: entry.contractNumber?.trim() || null,
    partnerStoreId: store.id,
    submittedById,
  });
  return record;
}
