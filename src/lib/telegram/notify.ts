import type { InlineKeyboard } from "grammy";
import { botApi } from "../partner-alerts";
import { pushToUser } from "../push";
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

export async function notifyChat(chatId: string, text: string): Promise<void> {
  await sendToChats([chatId], text);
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
  // The same notice also arrives as a phone push in the store app (lib/push.ts; never throws).
  const telegram = async () => {
    try {
      await sendToChats(await chatIdsForUser(userId), text, keyboard);
    } catch (err) {
      console.error("[telegram-notify] user", err);
    }
  };
  await Promise.all([telegram(), pushToUser(userId, text)]);
}
