/**
 * App Store consumables that top up the wallet (App Review 3.1.1: the iOS app sells digital credit only through
 * In-App Purchase). Product id → so'm credited. The ids must match the products in App Store Connect.
 * Client-safe: no server imports.
 */
export const APPLE_TOPUPS: Readonly<Record<string, number>> = {
  "uz.temdon.imei.topup.10000": 10_000,
  "uz.temdon.imei.topup.20000": 20_000,
  "uz.temdon.imei.topup.50000": 50_000,
  "uz.temdon.imei.topup.100000": 100_000,
};

export const APPLE_TOPUP_IDS = Object.keys(APPLE_TOPUPS);
