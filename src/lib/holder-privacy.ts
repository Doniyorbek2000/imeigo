import { maskName, maskPhone } from "./mask";
import type { StoredOwnedPhone } from "./owner";
import { prisma } from "./prisma";
import { withDb } from "./store";

/**
 * A phone registered for someone else, as its registrar may see it (user's decision, 2026-12-19): no IMEI, serial
 * or model, and the holder only masked. The row stays, so the registrar can still report it lost or remove it.
 * The owner's own phones pass through unchanged.
 */
export function hideHolderData<T extends StoredOwnedPhone>(phone: T): T {
  if (!phone.holderName) return phone;
  return {
    ...phone,
    imei: "",
    imei2: null,
    serialNumber: null,
    brand: null,
    model: null,
    holderName: maskName(phone.holderName),
    holderPhone: phone.holderPhone ? maskPhone(phone.holderPhone) : null,
    // Without "+", like the stored number.
    backupPhone: phone.backupPhone ? maskPhone(phone.backupPhone).slice(1) : null,
  };
}

/** What to call the phone in a message to this user when they registered it for someone else; null for any other phone. */
export async function heldPhoneName(userId: string, imei: string): Promise<string | null> {
  const { data } = await withDb<{ label: string | null; holderName?: string | null } | null>(
    async () =>
      prisma.ownedPhone.findFirst({
        where: { userId, holderName: { not: null }, OR: [{ imei }, { imei2: imei }] },
        select: { label: true, holderName: true },
      }),
    (db) => ({
      result: (db.ownedPhones ?? []).find((p) => p.userId === userId && p.holderName && (p.imei === imei || p.imei2 === imei)) ?? null,
    })
  );
  return data?.holderName ? data.label || maskName(data.holderName) : null;
}
