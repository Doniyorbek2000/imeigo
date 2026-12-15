import { InlineKeyboard, type Context } from "grammy";
import { findChatIdentity, type BotRole, type TelegramIdentity } from "./accounts";

/** Shared helpers for the role menus. Dynamic text is sent as plain text, so user input can't break formatting. */

export const BACK_TO_MENU = new InlineKeyboard().text("⬅️ Menyu", "menu");
export const LIST_LIMIT = 10;

/** Account actions are private-chat only: in a group every member would act as the linked account. */
export function chatIdOf(ctx: Context): string | null {
  return ctx.chat?.type === "private" ? String(ctx.chat.id) : null;
}

export function som(amount: number): string {
  return `${amount.toLocaleString("ru-RU").replace(/,/g, " ")} so'm`;
}

/** The chat's web account if it has one of the roles; otherwise answers why not and returns null. */
export async function requireRole(ctx: Context, roles: BotRole[]): Promise<TelegramIdentity | null> {
  const chatId = chatIdOf(ctx);
  const who = chatId ? await findChatIdentity(chatId) : null;
  if (who && roles.includes(who.role)) return who;
  await ctx.reply(
    who ? "⛔ Bu bo'lim sizning hisobingiz uchun emas." : "🔗 Avval hisobingizni ulang: saytda Profil → Telegram botga ulash.",
    { reply_markup: BACK_TO_MENU },
  );
  return null;
}

/** Answers the button tap (stops the spinner) and returns the id after the callback prefix. */
export async function tapped(ctx: Context): Promise<string> {
  await ctx.answerCallbackQuery().catch(() => undefined);
  return String(ctx.match?.[1] ?? "");
}

// ─── Multi-step inputs ───────────────────────────────────────────────────────

export type PendingInput =
  | { kind: "partner-add"; step: "imei" | "contract"; imei?: string }
  | { kind: "owner-report"; phoneId: string; status: "STOLEN" | "LOST" }
  | { kind: "admin-user-search" }
  | { kind: "admin-imei" }
  | { kind: "admin-banner" }
  | { kind: "lost-number"; by: LostActor }
  | { kind: "lost-code"; by: LostActor; phone12: string }
  | { kind: "appeal" }
  | { kind: "admin-reply"; chatId: string }
  | { kind: "admin-topup"; userId: string }
  | { kind: "wallet-amount" };

/** Who is changing a phone's status with an SMS code: its owner, or a store holding the customer's code. */
export type LostActor = "self" | "store";

const INPUT_TTL_MS = 10 * 60 * 1000;
// shortcut: in-memory, fine for the single pm2 instance; move to the DB if the app is scaled out.
const pending = new Map<string, { input: PendingInput; at: number }>();

export function setPending(chatId: string, input: PendingInput): void {
  pending.set(chatId, { input, at: Date.now() });
}

/** The chat's open question, if it has not expired. */
export function takePending(chatId: string): PendingInput | null {
  const entry = pending.get(chatId);
  if (!entry || Date.now() - entry.at > INPUT_TTL_MS) {
    pending.delete(chatId);
    return null;
  }
  return entry.input;
}

export function clearPending(chatId: string): void {
  pending.delete(chatId);
}
