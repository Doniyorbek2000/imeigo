import { NextResponse, type NextRequest } from "next/server";
import { getCurrentSession } from "./auth";
import { rateLimit } from "./rate-limit";
import { TOPUP_MAX, TOPUP_MIN } from "./wallet";
import { clickCheckoutUrl, isClickApplePayOn, isClickWalletConfigured } from "./wallet-click";
import { isPaymeTestMode, isPaymeWalletConfigured, paymeCheckoutUrl } from "./wallet-payme";

/** One place that knows which providers are live and builds their payment links (site, app and bot). */

export type TopupProvider = "payme" | "click";

export interface TopupProviders {
  payme: boolean;
  click: boolean;
  applePay: boolean;
  paymeTest: boolean;
  /** Telegram username (no @) of the admin who tops wallets up by hand. */
  adminTelegram: string;
}

const DEFAULT_ADMIN_TELEGRAM = "admaiuz";

/** WALLET_ADMIN_TELEGRAM if it is a valid Telegram username, else the default. */
export function walletAdminTelegram(): string {
  const fromEnv = process.env.WALLET_ADMIN_TELEGRAM?.trim().replace(/^@/, "") ?? "";
  return /^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(fromEnv) ? fromEnv : DEFAULT_ADMIN_TELEGRAM;
}

export function topupProviders(): TopupProviders {
  const click = isClickWalletConfigured();
  return {
    payme: isPaymeWalletConfigured(),
    click,
    applePay: click && isClickApplePayOn(),
    paymeTest: isPaymeTestMode(),
    adminTelegram: walletAdminTelegram(),
  };
}

export function isTopupAmount(amount: unknown): amount is number {
  return typeof amount === "number" && Number.isInteger(amount) && amount >= TOPUP_MIN && amount <= TOPUP_MAX;
}

export function appOrigin(): string {
  return process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, "") || "https://imei.temdon.uz";
}

/** The provider's payment page, or null when that provider is not configured. Returns to /wallet?paid=<provider>. */
export function topupUrl(provider: TopupProvider, userId: string, amount: number, lang: "uz" | "ru" | "en" = "uz"): string | null {
  const back = `${appOrigin()}/wallet?paid=${provider}`;
  if (provider === "payme") return isPaymeWalletConfigured() ? paymeCheckoutUrl(userId, amount, back, lang) : null;
  return isClickWalletConfigured() ? clickCheckoutUrl(userId, amount, back) : null;
}

/** Route body for POST /api/wallet/<provider>: a signed-in, non-admin account asks for a payment page. Body: { amount (so'm), lang? }. */
export async function startTopup(request: NextRequest, provider: TopupProvider): Promise<NextResponse> {
  const session = await getCurrentSession();
  if (!session || session.role === "ADMIN") return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const limited = rateLimit(request, `wallet-${provider}`, 20, 60 * 60 * 1000);
  if (limited) return limited;
  const body = (await request.json().catch(() => null)) as { amount?: unknown; lang?: unknown } | null;
  const amount = Number(body?.amount);
  if (!isTopupAmount(amount)) return NextResponse.json({ error: "BAD_AMOUNT" }, { status: 400 });
  const lang = body?.lang === "ru" || body?.lang === "en" ? body.lang : "uz";
  const url = topupUrl(provider, session.userId, amount, lang);
  if (!url) return NextResponse.json({ error: "PROVIDER_UNAVAILABLE" }, { status: 503 });
  return NextResponse.json({ url });
}
