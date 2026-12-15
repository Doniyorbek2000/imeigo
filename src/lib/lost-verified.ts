import { closeVerifiedReport, listPhonesByNumber, publishVerifiedReport } from "./phone-status";
import { getPartnerStore, type StoredPartnerStore } from "./store";
import { announceNewReport, announceVerifiedStatus } from "./telegram/events";

/**
 * The step after an SMS code was typed back: changing one linked phone's status. Shared by the
 * Telegram bot and the website so both apply, record and announce it the same way.
 */

export type LostAction = "STOLEN" | "LOST" | "FOUND";
export type LostActor = "self" | "store";

export function maskPhone(phone12: string): string {
  return `+${phone12.slice(0, 5)} *** ** ${phone12.slice(10)}`;
}

/** The store acting with a customer's code, only while it is verified. */
export async function verifiedStore(partnerStoreId: string | null | undefined): Promise<StoredPartnerStore | null> {
  const store = partnerStoreId ? await getPartnerStore(partnerStoreId) : null;
  return store?.verified ? store : null;
}

export type ApplyOutcome = "DONE" | "NOT_LINKED" | "NOTHING_OPEN";

export async function applyLostAction(input: {
  phone12: string;
  phoneId: string;
  action: LostAction;
  store: StoredPartnerStore | null;
}): Promise<ApplyOutcome> {
  // The phone must still be linked to the number that was proven.
  const phone = (await listPhonesByNumber(input.phone12)).find((p) => p.id === input.phoneId);
  if (!phone) return "NOT_LINKED";
  const by = input.store
    ? `"${input.store.storeName}" do'koni, mijoz kodi bilan (${maskPhone(input.phone12)})`
    : `Egasi, ${maskPhone(input.phone12)} raqami orqali`;

  if (input.action === "FOUND") {
    if (!(await closeVerifiedReport(phone))) return "NOTHING_OPEN";
  } else {
    const pending = await publishVerifiedReport({
      phone,
      status: input.action,
      contact: `+${input.phone12}`,
      note: `SMS-kod bilan tasdiqlangan: ${by}`,
      storeName: input.store?.storeName ?? null,
      partnerStoreId: input.store?.id ?? null,
    });
    if (pending) await announceNewReport(pending); // admins get approve/reject buttons
  }
  await announceVerifiedStatus({ ownerUserId: phone.userId, device: phone, status: input.action, by });
  return "DONE";
}
