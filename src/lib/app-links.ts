/** Public Telegram bot link (support, IMEI checks, account alerts). */
export const TELEGRAM_BOT_URL = process.env.NEXT_PUBLIC_TELEGRAM_BOT_URL || "https://t.me/imego_uzbot";

/** "tel:998901234567" (owner login key) or "998901234567" -> "+998 90 123 45 67"; anything else unchanged. */
export function displayLogin(login: string): string {
  const m = login.replace(/^(?:tel|shop):/, "").match(/^998(\d{2})(\d{3})(\d{2})(\d{2})$/);
  return m ? `+998 ${m[1]} ${m[2]} ${m[3]} ${m[4]}` : login;
}
