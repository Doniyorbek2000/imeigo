import { maskPhone } from "./mask";
import { issueOtp, verifyOtp } from "./otp";
import type { OwnedPhoneView } from "./owner";
import { closeVerifiedReport, listPhonesByNumber, lostCodeTargets, publishVerifiedReport } from "./phone-status";
import { otpMessage, sendSms } from "./sms";
import { getPartnerStore, type StoredPartnerStore } from "./store";
import { announceNewReport, announceVerifiedStatus } from "./telegram/events";

/**
 * Lost/stolen by SMS code: sending the codes, checking one, and changing a linked phone's status. Shared by
 * the Telegram bot and the website so both apply, record and announce it the same way.
 */

export type LostAction = "STOLEN" | "LOST" | "FOUND";
export type LostActor = "self" | "store";

/** The store acting with a customer's code, only while it is verified. */
export async function verifiedStore(partnerStoreId: string | null | undefined): Promise<StoredPartnerStore | null> {
  const store = partnerStoreId ? await getPartnerStore(partnerStoreId) : null;
  return store?.verified ? store : null;
}

/**
 * What a typed-back code proves: `phone12` is the number that was asked about, `target` the second SIM that got
 * the code. It opens only the phones holding that second SIM: anyone can save a phone with someone else's number
 * as its holder, so a code sent to their SIM must not reach the other phones linked to that number.
 */
export interface LostProof {
  phone12: string;
  target: string;
}

export async function phonesForProof(proof: LostProof): Promise<OwnedPhoneView[]> {
  return (await listPhonesByNumber(proof.phone12)).filter((p) => p.backupPhone === proof.target);
}

export type SendLostCodesResult = { sentTo: string[] } | { error: "NO_PHONES" | "NO_BACKUP_PHONE" | "CODE_COOLDOWN" | "CODE_LIMIT" | "SMS_FAILED" };

/** Texts every second SIM linked to the number a code of its own. */
export async function sendLostCodes(phone12: string): Promise<SendLostCodesResult> {
  const phones = await listPhonesByNumber(phone12);
  if (phones.length === 0) return { error: "NO_PHONES" };
  const targets = lostCodeTargets(phones);
  if (targets.length === 0) return { error: "NO_BACKUP_PHONE" };

  const sentTo: string[] = [];
  let error: "CODE_COOLDOWN" | "CODE_LIMIT" | "SMS_FAILED" = "SMS_FAILED";
  for (const target of targets) {
    const issued = await issueOtp(target, "LOST", Date.now(), phone12);
    if ("error" in issued) {
      error = issued.error;
      continue;
    }
    try {
      await sendSms(target, otpMessage(issued.code));
      sentTo.push(target);
    } catch (err) {
      console.error("[lost] sms failed", err instanceof Error ? err.message : err);
    }
  }
  return sentTo.length ? { sentTo } : { error };
}

/** The proof the code gives, or null when it matches none of the number's second SIMs. */
export async function verifyLostCode(phone12: string, code: string): Promise<LostProof | null> {
  for (const target of lostCodeTargets(await listPhonesByNumber(phone12))) {
    if (await verifyOtp(target, "LOST", code, Date.now(), phone12)) return { phone12, target };
  }
  return null;
}

export type ApplyOutcome = "DONE" | "NOT_LINKED" | "NOTHING_OPEN";

export async function applyLostAction(input: {
  proof: LostProof;
  phoneId: string;
  action: LostAction;
  store: StoredPartnerStore | null;
}): Promise<ApplyOutcome> {
  const { phone12 } = input.proof;
  // The phone must still be linked to the numbers that were proven.
  const phone = (await phonesForProof(input.proof)).find((p) => p.id === input.phoneId);
  if (!phone) return "NOT_LINKED";
  const by = input.store
    ? `"${input.store.storeName}" do'koni, mijoz kodi bilan (${maskPhone(phone12)})`
    : `Egasi, ${maskPhone(phone12)} raqami orqali`;

  if (input.action === "FOUND") {
    if (!(await closeVerifiedReport(phone))) return "NOTHING_OPEN";
  } else {
    const pending = await publishVerifiedReport({
      phone,
      status: input.action,
      contact: `+${phone12}`,
      note: `SMS-kod bilan tasdiqlangan: ${by}`,
      storeName: input.store?.storeName ?? null,
      partnerStoreId: input.store?.id ?? null,
    });
    if (pending) await announceNewReport(pending); // admins get approve/reject buttons
  }
  await announceVerifiedStatus({ ownerUserId: phone.userId, device: phone, status: input.action, by });
  return "DONE";
}
