/**
 * The store's IMEGO account, reached through the web app (POST /api/internal/stock there). A phone leaving the stock
 * is paid from the store owner's wallet; putting it in is free.
 */
import { randomUUID } from "node:crypto";
import { prisma } from "./prisma";
import { ShopError } from "./shop-error";
import { withDb } from "./store";

const TIMEOUT_MS = 8000;
/** The web app itself waits up to 10 s for the SMS gateway. */
const SMS_TIMEOUT_MS = 15_000;
/** The page must not wait long for a balance it can show without. */
const BALANCE_TIMEOUT_MS = 2500;
/** Longer than any charge can still be under way. */
const REFUND_RETRY_AFTER_MS = 60_000;
const REFUND_BATCH = 100;
/** Room for one web call inside a transaction, plus other sellers waiting for the same till. */
export const PAID_TX = { maxWait: 10_000, timeout: 20_000 };

export interface Buyer {
  phone: string;
  name: string;
  code: string;
}
export type ImeiInfo = { imei: string; model: string; flag: "STOLEN" | "LOST" | "MDM_LOCKED" | "INSTALLMENT" | null };

const money = (n: unknown) => `${new Intl.NumberFormat("ru-RU").format(Number(n) || 0)} so'm`;
const DOWN = "IMEGO bilan aloqa yo'q. Birozdan keyin qayta urinib ko'ring.";
const REFUSALS: Record<string, string> = {
  NO_ACCOUNT: "Do'kon egasining IMEGO hisobi topilmadi",
  INVALID_IMEI: "IMEI noto'g'ri",
  INVALID_PHONE: "Xaridor raqami noto'g'ri (+998 XX XXX XX XX)",
  INVALID_NAME: "Xaridor ismini kiriting",
  INVALID_CODE: "SMS kod noto'g'ri yoki eskirgan",
  CODE_COOLDOWN: "Kod hozirgina yuborildi. Bir daqiqadan keyin qayta yuboring.",
  CODE_LIMIT: "Bu raqamga juda ko'p kod yuborildi. Bir soatdan keyin urinib ko'ring.",
  SMS_FAILED: "SMS yuborilmadi. Qayta urinib ko'ring.",
  OWNED_BY_OTHER: "Bu telefon IMEGO'da boshqa odam nomida. Xaridorga rasmiylashtirib bo'lmaydi.",
  REPORT_OPEN: "Bu telefon yo'qolgan yoki o'g'irlangan deb e'lon qilingan",
  ALREADY_THEIRS: "Bu telefon allaqachon shu xaridor nomida",
  SELF: "Bu do'konning o'z raqami. Xaridor raqamini kiriting.",
  LIMIT: "Xaridor hisobida telefonlar soni to'lgan",
  NOT_OWNED: "Telefon xaridor hisobida emas, kod kerak emas",
  OWNER_UNREACHABLE: "Xaridorning telefon raqami topilmadi",
};

/** The web app answered and said no: nothing was charged. */
class Refused extends ShopError {}

/** Null when the apps are not connected (no shared secret). */
async function post(body: object, timeout = TIMEOUT_MS): Promise<Record<string, unknown> | null> {
  const secret = process.env.MDM_BOT_SECRET?.trim();
  if (!secret) return null;
  const base = (process.env.WEB_INTERNAL_URL || "http://127.0.0.1:3030").replace(/\/$/, "");
  let res: Response;
  let data: Record<string, unknown>;
  try {
    res = await fetch(`${base}/api/internal/stock`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-bot-secret": secret },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeout),
      cache: "no-store",
    });
    data = (await res.json()) as Record<string, unknown>;
  } catch (err) {
    console.error("[imego]", err instanceof Error ? err.message : err);
    throw new ShopError(DOWN);
  }
  if (res.ok) return data;
  if (res.status !== 409) {
    console.error("[imego] HTTP", res.status);
    throw new ShopError(DOWN);
  }
  if (data.error === "INSUFFICIENT_FUNDS") {
    throw new Refused(`Do'kon egasining IMEGO hamyonida pul yetarli emas. Ombordan chiqarish narxi: ${money(data.price)}. Hamyonni to'ldiring.`);
  }
  throw new Refused(REFUSALS[String(data.error)] ?? "IMEGO so'rovni rad etdi");
}

/** The owner login that came from IMEGO pays. Null for a store made by the admin and never linked: it has no wallet. */
async function payerOf(storeId: string): Promise<string | null> {
  const owner = await prisma.user.findFirst({ where: { storeId, role: "STORE_ADMIN", webUserId: { not: null } }, orderBy: { createdAt: "asc" } });
  return owner?.webUserId ?? null;
}

/** Gives the fee back now, or leaves it to retryRefunds(). Never throws. */
async function refund(webUserId: string, ref: string): Promise<void> {
  try {
    const done = await post({ action: "refund", webUserId, ref });
    if (!done || Number(done.refunded) > 0) return;
  } catch {
    console.error("[imego] refund postponed", ref);
  }
  // Nothing given back also means: ask once more, a charge whose answer was lost may still be on its way.
  await prisma.pendingRefund
    .upsert({ where: { ref }, create: { ref, webUserId }, update: {} })
    .catch((err) => console.error("[imego] refund lost", ref, err));
}

/** Repeats the postponed refunds. IMEGO gives a ref back only once, so asking again is safe. */
export async function retryRefunds(now = Date.now()): Promise<void> {
  const before = new Date(now - REFUND_RETRY_AFTER_MS);
  const rows = await withDb(
    () => prisma.pendingRefund.findMany({ where: { createdAt: { lt: before } }, orderBy: { createdAt: "asc" }, take: REFUND_BATCH }),
    () => []
  );
  for (const { ref, webUserId } of rows) {
    if (!(await post({ action: "refund", webUserId, ref }))) return;
    await prisma.pendingRefund.delete({ where: { ref } });
  }
}

export interface Payment {
  charge: (note: string) => Promise<void>;
  /** Registers the phone to its buyer; the same single fee. Returns the masked buyer. */
  handover: (imei: string, buyer: Buyer) => Promise<string>;
}

/**
 * Runs `work`, which pays as its last step. When anything fails after the wallet may have been touched,
 * the money is given back.
 */
export async function withFee<T>(storeId: string, ref: string, work: (pay: Payment) => Promise<T>): Promise<T> {
  const payer = await payerOf(storeId);
  let isTouched = false;
  const call = async (body: object) => {
    if (!payer) return null;
    isTouched = true;
    try {
      return await post({ ...body, webUserId: payer, ref });
    } catch (err) {
      if (err instanceof Refused) isTouched = false;
      throw err;
    }
  };
  try {
    return await work({
      charge: async (note) => void (await call({ action: "charge", note })),
      handover: async (imei, buyer) => {
        const done = await call({ action: "handover-confirm", imei, ...buyer });
        if (!done) throw new ShopError(REFUSALS.NO_ACCOUNT);
        return String(done.buyer);
      },
    });
  } catch (err) {
    if (payer && isTouched) await refund(payer, ref);
    throw err;
  }
}

/** Pays for an installment sale when the phone is in this store's stock. Returns how to give the money back. */
export async function payInstallmentFee(storeId: string, imeis: string[]): Promise<() => Promise<void>> {
  const isInStock = await withDb(async () => (await prisma.stockItem.count({ where: { storeId, ...inStock(imeis) } })) > 0, () => false);
  if (!isInStock) return async () => undefined;
  const ref = `nasiya:${randomUUID()}`;
  await withFee(storeId, ref, (pay) => pay.charge("Ombordan nasiyaga sotuv"));
  const payer = await payerOf(storeId);
  return async () => {
    if (payer) await refund(payer, ref);
  };
}

/** Stock rows that hold any of these IMEIs, in either SIM slot. */
export const inStock = (imeis: string[]) => ({ qty: { gt: 0 }, OR: [{ imei: { in: imeis } }, { imei2: { in: imeis } }] });

/** Takes a returned phone off its buyer (`code` from the buyer's SMS) and gives the fee back; false when it stays with the buyer. */
export async function releasePhone(storeId: string, imei: string, ref: string, code: string): Promise<boolean> {
  const webUserId = await payerOf(storeId);
  if (!webUserId) return true;
  return (await post({ action: "release", webUserId, imei, ref, code }))?.isFree !== false;
}

export async function refundFee(storeId: string, ref: string): Promise<void> {
  const payer = await payerOf(storeId);
  if (payer) await refund(payer, ref);
}

/** Sends the buyer's SMS code: for a sale ("handover-send") or for bringing the phone back ("release-send"). Returns the masked number. */
export async function sendBuyerCode(storeId: string, body: { action: "handover-send"; imei: string; phone: string; name: string } | { action: "release-send"; imei: string }): Promise<string> {
  const webUserId = await payerOf(storeId);
  const sent = webUserId && (await post({ ...body, webUserId }, SMS_TIMEOUT_MS));
  if (!sent) throw new ShopError(REFUSALS.NO_ACCOUNT);
  return String(sent.masked);
}

/** What IMEGO knows about these IMEIs; null when it cannot be asked now. */
export async function checkImeis(imeis: string[]): Promise<ImeiInfo[] | null> {
  const data = await post({ action: "check", imeis }).catch(() => null);
  return data ? (data.phones as ImeiInfo[]) : null;
}

/** The fee and the wallet balance; null when the store pays nothing here or IMEGO does not answer. */
export async function storeWallet(storeId: string): Promise<{ price: number; balance: number } | null> {
  const webUserId = await payerOf(storeId);
  if (!webUserId) return null;
  const data = await post({ action: "wallet", webUserId }, BALANCE_TIMEOUT_MS).catch(() => null);
  return data && { price: Number(data.price), balance: Number(data.balance) };
}
