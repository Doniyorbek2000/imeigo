import { prisma } from "./prisma";
import { withDb, writeDemoDb } from "./store";

/**
 * A store's own Payme / Click merchant. Buyers pay the store directly: each store points its merchant
 * cabinet at /api/webhooks/payme/<storeId> and /api/webhooks/click/<storeId>, checked with these keys.
 */
export interface StoreGateway {
  paymeMerchantId: string | null;
  paymeKey: string | null;
  clickServiceId: string | null;
  clickMerchantId: string | null;
  clickSecretKey: string | null;
}

export const EMPTY_GATEWAY: StoreGateway = {
  paymeMerchantId: null,
  paymeKey: null,
  clickServiceId: null,
  clickMerchantId: null,
  clickSecretKey: null,
};

const FIELDS = Object.keys(EMPTY_GATEWAY) as (keyof StoreGateway)[];
// Merchant ids are hex/digits, keys are printable tokens: anything else is a paste mistake.
const PATTERN: Record<keyof StoreGateway, RegExp> = {
  paymeMerchantId: /^[a-f0-9]{24}$/i,
  paymeKey: /^[\x21-\x7e]{8,128}$/,
  clickServiceId: /^\d{1,12}$/,
  clickMerchantId: /^\d{1,12}$/,
  clickSecretKey: /^[\x21-\x7e]{4,128}$/,
};

export async function getStoreGateway(storeId: string): Promise<StoreGateway> {
  return withDb(
    async () => {
      const s = await prisma.store.findUnique({ where: { id: storeId }, select: Object.fromEntries(FIELDS.map((f) => [f, true])) });
      return s ? { ...EMPTY_GATEWAY, ...(s as Partial<StoreGateway>) } : EMPTY_GATEWAY;
    },
    (db) => db.storeGateways?.[storeId] ?? EMPTY_GATEWAY
  );
}

export type GatewayPatchResult = { ok: true } | { ok: false; field: keyof StoreGateway };

/** Saves the fields present in `input`; "" clears one. A secret left out keeps its stored value. */
export async function setStoreGateway(storeId: string, input: Record<string, unknown>): Promise<GatewayPatchResult> {
  const patch: Partial<StoreGateway> = {};
  for (const field of FIELDS) {
    const raw = input[field];
    if (raw === undefined) continue;
    const value = typeof raw === "string" ? raw.trim() : "";
    if (value && !PATTERN[field].test(value)) return { ok: false, field };
    patch[field] = value || null;
  }
  await withDb(
    async () => {
      await prisma.store.update({ where: { id: storeId }, data: patch });
    },
    (db) => {
      db.storeGateways = { ...db.storeGateways, [storeId]: { ...EMPTY_GATEWAY, ...db.storeGateways?.[storeId], ...patch } };
      writeDemoDb(db);
    }
  );
  return { ok: true };
}

/** What the panel may show: which methods are on and the public ids, never the keys. */
export function gatewayView(g: StoreGateway) {
  return {
    payme: Boolean(g.paymeMerchantId && g.paymeKey),
    click: Boolean(g.clickServiceId && g.clickMerchantId && g.clickSecretKey),
    paymeMerchantId: g.paymeMerchantId,
    clickServiceId: g.clickServiceId,
    clickMerchantId: g.clickMerchantId,
  };
}

/**
 * Checkout links for one installment payment, or null for a method the store has not set up.
 * Payme and Click both carry the IMEI, which is how the webhooks find the device.
 */
export function payLinks(g: StoreGateway, imei: string, amount: number, returnUrl: string) {
  const view = gatewayView(g);
  const payme = view.payme
    ? `https://checkout.paycom.uz/${Buffer.from(`m=${g.paymeMerchantId};ac.imei=${imei};a=${amount * 100};c=${returnUrl}`).toString("base64")}`
    : null;
  const click = view.click
    ? `https://my.click.uz/services/pay?${new URLSearchParams({
        service_id: g.clickServiceId!,
        merchant_id: g.clickMerchantId!,
        amount: String(amount),
        transaction_param: imei,
        return_url: returnUrl,
      })}`
    : null;
  return { payme, click };
}
