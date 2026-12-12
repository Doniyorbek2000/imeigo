import type { InlineKeyboard } from "grammy";
import { botApi } from "../partner-alerts";
import { adminChatIds, chatIdsForUser } from "./accounts";

/** Plain-text push to each chat. Never throws: a notification must not fail the action that caused it. */
async function sendToChats(chatIds: string[], text: string, keyboard?: InlineKeyboard): Promise<void> {
  const api = botApi();
  if (!api || chatIds.length === 0) return;
  await Promise.all(
    chatIds.map((chatId) =>
      api.sendMessage(chatId, text, keyboard ? { reply_markup: keyboard } : undefined).catch((err) => {
        console.error("[telegram-notify] send failed", chatId, err instanceof Error ? err.message : err);
      }),
    ),
  );
}

export async function notifyAdmins(text: string, keyboard?: InlineKeyboard): Promise<void> {
  try {
    await sendToChats(await adminChatIds(), text, keyboard);
  } catch (err) {
    console.error("[telegram-notify] admins", err);
  }
}

export async function notifyUser(userId: string | null | undefined, text: string, keyboard?: InlineKeyboard): Promise<void> {
  if (!userId) return;
  try {
    await sendToChats(await chatIdsForUser(userId), text, keyboard);
  } catch (err) {
    console.error("[telegram-notify] user", err);
  }
}
