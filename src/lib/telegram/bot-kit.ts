import { GrammyError, InlineKeyboard, type Context } from "grammy";
import { DICTIONARIES } from "../i18n";
import { findChatIdentity, type BotRole, type TelegramIdentity } from "./accounts";

/** Shared helpers for the role menus. Dynamic text is sent as plain text, so user input can't break formatting. */

/** "menu" sends the menu as a new message (receipts and results stay in the chat); "home" turns the tapped screen into it. */
export const BACK_TO_MENU = new InlineKeyboard().text("⬅️ Menyu", "menu");
export const SCREEN_HOME = new InlineKeyboard().text("⬅️ Menyu", "home");
export const MENU_TITLE = "📋 Menyu";
export const LIST_LIMIT = 10;
export const ERROR_TEXT = "⚠️ Xatolik yuz berdi. Birozdan so'ng qayta urinib ko'ring.";
export const STATUS_UZ: Record<string, string> = DICTIONARIES.uz.statusLabels;

/** "21.12.2026, 16:23" in Tashkent time (the server runs in UTC). */
export function when(iso: string, withTime = true): string {
  return new Date(iso).toLocaleString("ru-RU", { timeZone: "Asia/Tashkent", dateStyle: "short", ...(withTime && { timeStyle: "short" }) });
}

/**
 * Shows a menu screen: a tap inside the menu changes that message in place, so the chat does not fill up with
 * old menus. A tap on anything else (a result, a receipt, a notice) gets a new message and keeps the old one.
 */
export async function screen(ctx: Context, text: string, keyboard: InlineKeyboard = SCREEN_HOME): Promise<void> {
  const message = ctx.callbackQuery?.message;
  const buttons = message?.reply_markup?.inline_keyboard.flat() ?? [];
  const isScreen = message?.text?.startsWith(MENU_TITLE) || buttons.some((b) => "callback_data" in b && b.callback_data === "home");
  if (isScreen) {
    try {
      await ctx.editMessageText(text, { reply_markup: keyboard });
      return;
    } catch (err) {
      if (err instanceof GrammyError && err.description.includes("message is not modified")) return;
      // Too old to edit: fall through to a new message.
    }
  }
  await ctx.reply(text, { reply_markup: keyboard });
}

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

/** Downloads a file someone sent (bot API getFile + file URL). Null on any failure or if it is over `maxBytes`. */
export async function downloadTelegramFile(ctx: Context, fileId: string, maxBytes: number): Promise<Uint8Array | null> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) return null;
  try {
    const file = await ctx.api.getFile(fileId);
    if (!file.file_path || (file.file_size ?? 0) > maxBytes) return null;
    const res = await fetch(`https://api.telegram.org/file/bot${token}/${file.file_path}`);
    if (!res.ok) return null;
    const buf = new Uint8Array(await res.arrayBuffer());
    return buf.length > maxBytes ? null : buf;
  } catch (err) {
    console.error("[telegram-bot] file download failed", err instanceof Error ? err.message : err);
    return null;
  }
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
