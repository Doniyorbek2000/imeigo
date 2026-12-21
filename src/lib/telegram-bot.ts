import { Bot } from "grammy";
import { linkTelegramChat } from "./partner-alerts";
import { registerAdminHandlers } from "./telegram/bot-admin";
import { registerAdminExtraHandlers } from "./telegram/bot-admin-extra";
import { handleCheckText, registerCheckHandlers } from "./telegram/bot-check";
import { BACK_TO_MENU, chatIdOf, clearPending, ERROR_TEXT } from "./telegram/bot-kit";
import { registerLostHandlers } from "./telegram/bot-lost";
import { handleLinkPayload, handlePendingInput, registerMenuHandlers, sendMenu } from "./telegram/bot-menu";
import { registerMdmHandlers } from "./telegram/bot-mdm";
import { registerOwnerHandlers } from "./telegram/bot-owner";
import { registerPartnerHandlers } from "./telegram/bot-partner";
import { registerWalletHandlers } from "./telegram/bot-wallet";

let cachedBot: Bot | null = null;
let cachedToken: string | null = null;

export function getTelegramBot(): Bot | null {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) return null;

  if (cachedBot && cachedToken === token) {
    return cachedBot;
  }

  const bot = new Bot(token);
  // A tap or a /command abandons any open question (else e.g. an IMEI is read as a wallet amount);
  // handlers that ask a new question set it again after this runs.
  bot.use(async (ctx, next) => {
    const chatId = chatIdOf(ctx);
    if (chatId && (ctx.callbackQuery || ctx.message?.text?.startsWith("/"))) clearPending(chatId);
    await next();
  });
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://imei.temdon.uz";

  bot.command("start", async (ctx) => {
    // Deep link from /partner: t.me/<bot>?start=link_<token> binds this chat for check alerts.
    const payload = ctx.match.trim();
    if (payload.startsWith("link_") && ctx.chat) {
      const storeName = await linkTelegramChat(payload.slice(5), String(ctx.chat.id));
      await ctx.reply(
        storeName
          ? `✅ "${storeName}" do'koni ulandi. Nasiyadagi telefoningiz IMEI'si tekshirilganda shu yerga xabar keladi.`
          : "❌ Havola eskirgan yoki noto'g'ri. Kabinetdan yangi havola oling.",
        { reply_markup: BACK_TO_MENU },
      );
      return;
    }
    // u_<token> (web account) and m_<token> (installment panel) bind this chat for management.
    if (await handleLinkPayload(ctx, payload, baseUrl)) return;
    await sendMenu(ctx, baseUrl);
  });

  registerMenuHandlers(bot, baseUrl);
  registerAdminHandlers(bot);
  // Before the check handlers: a photo an admin sends for an ad must not be read as a barcode.
  registerAdminExtraHandlers(bot);
  registerCheckHandlers(bot, baseUrl);
  registerLostHandlers(bot);
  registerPartnerHandlers(bot);
  registerOwnerHandlers(bot);
  registerMdmHandlers(bot);
  registerWalletHandlers(bot);

  bot.on("message:text", async (ctx) => {
    const text = ctx.message.text.trim();
    if (await handlePendingInput(ctx, text)) return;
    await handleCheckText(ctx, text, baseUrl);
  });

  // A button this version no longer has: without an answer Telegram keeps its spinner running.
  bot.on("callback_query", async (ctx) => {
    await ctx.answerCallbackQuery({ text: "Bu tugma eskirgan. /menu ni bosing." }).catch(() => undefined);
  });

  // Log and swallow handler errors: the webhook still answers 200, so Telegram does not redeliver the update forever.
  bot.catch(async ({ error, ctx }) => {
    console.error("[telegram-bot]", error);
    if (chatIdOf(ctx)) await ctx.reply(ERROR_TEXT, { reply_markup: BACK_TO_MENU }).catch(() => undefined);
  });

  cachedBot = bot;
  cachedToken = token;
  return bot;
}
