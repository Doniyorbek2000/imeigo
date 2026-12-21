import { InlineKeyboard, type Bot, type Context } from "grammy";
import { findChatIdentity, linkUserChat, unlinkChat, USER_LINK_PREFIX } from "./accounts";
import { adminMenuRows } from "./bot-admin";
import { adminExtraMenuRows, handleAdminInput, handleAdminTopupInput } from "./bot-admin-extra";
import { chatIdOf, clearPending, MENU_TITLE, screen, takePending } from "./bot-kit";
import { mdmMenuRows, resolveMdm } from "./bot-mdm";
import { ownerMenuRows } from "./bot-owner";
import { handlePartnerAddInput, partnerMenuRows } from "./bot-partner";
import { handleOwnerReportInput } from "./bot-owner";
import { handleAdminReplyInput, handleAppealInput, handleLostInput, lostMenuRows } from "./bot-lost";
import { isMdmBridgeConfigured, mdmCall, MDM_LINK_PREFIX } from "./mdm-client";
import { adminPaymentsMenuRows, handleWalletAmountInput, walletMenuRows } from "./bot-wallet";

const GUEST_INTRO = [
  "IMEGO telefonni IMEI bo'yicha tekshiradi: nasiyadami, o'g'irlanganmi yoki yo'qolganmi.",
  "Проверка телефона по IMEI: рассрочка, кража, потеря.",
  "",
  "👉 15 ta raqamni yoki shtrix-kod rasmini shu chatga yuboring.",
  "",
  "Telefonlaringiz yoki do'koningizni shu yerda boshqarish uchun hisobni ulang: saytda Profil → \"Telegram botga ulash\".",
].join("\n");

const ROLE_UZ = { USER: "Foydalanuvchi", PARTNER: "Do'kon", ADMIN: "Administrator" } as const;

/** The chat's own menu: checking first, then one section per linked account (web user/store/admin and the installment panel). */
export async function sendMenu(ctx: Context, baseUrl: string): Promise<void> {
  const chatId = chatIdOf(ctx);
  if (!chatId) return;
  clearPending(chatId);
  const [web, mdm] = await Promise.all([findChatIdentity(chatId), isMdmBridgeConfigured() ? resolveMdm(chatId) : null]);
  const isLinked = Boolean(web || mdm?.identity);
  const kb = new InlineKeyboard().text("🔍 IMEI tekshirish", "action_check").row();
  const header: string[] = [];

  if (web) {
    header.push(`👤 ${web.name} · ${ROLE_UZ[web.role]}`);
    if (web.role === "ADMIN") adminPaymentsMenuRows(adminExtraMenuRows(adminMenuRows(kb)));
    else walletMenuRows(web.role === "PARTNER" ? partnerMenuRows(kb) : ownerMenuRows(kb));
  }
  if (mdm?.identity) {
    header.push(`🏪 Nasiya paneli: ${mdm.identity.storeName ?? mdm.identity.email}${mdm.identity.role === "SUPER_ADMIN" ? " · super admin" : ""}`);
    mdmMenuRows(kb, mdm.identity);
  } else if (web?.role === "PARTNER" && isMdmBridgeConfigured()) {
    // One store account: the installment panel is created the first time the store opens it from the cabinet.
    kb.url("🔐 Nasiya savdoni ochish", `${baseUrl}/partner`).row();
  }
  lostMenuRows(kb, web?.role ?? null);
  kb.text("ℹ️ IMEI qayerda?", "action_howto");
  if (isLinked) kb.text("🔌 Botdan uzish", "x:unlink");
  else kb.url("🔗 Hisobni ulash", `${baseUrl}/profile`).row().url("🏪 Nasiya do'konlari uchun", `${baseUrl}/partner`);

  await screen(ctx, `${MENU_TITLE}\n${isLinked ? header.join("\n") : GUEST_INTRO}`, kb);
}

/** /start payloads: u_<token> web account, m_<token> installment panel user. Returns true when handled. */
export async function handleLinkPayload(ctx: Context, payload: string, baseUrl: string): Promise<boolean> {
  const chatId = chatIdOf(ctx);
  if (!chatId) return false;
  if (payload.startsWith(USER_LINK_PREFIX)) {
    const who = await linkUserChat(payload.slice(USER_LINK_PREFIX.length), chatId);
    await ctx.reply(who ? `✅ Hisob ulandi: ${who.name} (${ROLE_UZ[who.role]}).` : "❌ Havola eskirgan yoki noto'g'ri. Saytdan yangi havola oling.");
    if (who) await sendMenu(ctx, baseUrl);
    return true;
  }
  if (payload.startsWith(MDM_LINK_PREFIX)) {
    const res = await mdmCall("link", chatId, { token: payload.slice(MDM_LINK_PREFIX.length) });
    await ctx.reply(
      !res
        ? "⚠️ Nasiya paneli hozir javob bermayapti. Birozdan so'ng havolani qayta oching."
        : res.identity
          ? `✅ Nasiya paneli ulandi: ${res.identity.storeName ?? res.identity.email}.`
          : "❌ Havola eskirgan yoki noto'g'ri. Paneldan yangi havola oling.",
    );
    if (res?.identity) await sendMenu(ctx, baseUrl);
    return true;
  }
  return false;
}

/** /menu, the menu button, unlinking, and text replies that answer an open question. */
export function registerMenuHandlers(bot: Bot, baseUrl: string): void {
  bot.command("menu", (ctx) => sendMenu(ctx, baseUrl));
  bot.callbackQuery(["menu", "home"], async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => undefined);
    await sendMenu(ctx, baseUrl);
  });

  bot.callbackQuery("x:unlink", async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => undefined);
    await screen(
      ctx,
      "Bot bu chatdagi barcha hisoblardan uziladi va xabarnomalar to'xtaydi. Davom etasizmi?",
      new InlineKeyboard().text("🔌 Ha, uzish", "x:unlinkok").text("Bekor qilish", "home"),
    );
  });
  bot.callbackQuery("x:unlinkok", async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => undefined);
    const chatId = chatIdOf(ctx);
    if (!chatId) return;
    await Promise.all([unlinkChat(chatId), isMdmBridgeConfigured() ? mdmCall("unlink", chatId, {}) : null]);
    await screen(ctx, "✅ Uzildi. Qayta ulash uchun saytdagi \"Telegram botga ulash\" tugmasidan foydalaning.");
  });
}

/** Routes a text message to an open question (adding a record, describing a loss). Returns true when consumed. */
export async function handlePendingInput(ctx: Context, text: string): Promise<boolean> {
  const chatId = chatIdOf(ctx);
  const input = chatId ? takePending(chatId) : null;
  if (!chatId || !input) return false;
  if (input.kind === "partner-add") await handlePartnerAddInput(ctx, chatId, input.step, input.imei, text);
  else if (input.kind === "owner-report") await handleOwnerReportInput(ctx, chatId, input.phoneId, input.status, text);
  else if (input.kind === "lost-number" || input.kind === "lost-code") await handleLostInput(ctx, chatId, input, text);
  else if (input.kind === "appeal") await handleAppealInput(ctx, chatId, text);
  else if (input.kind === "admin-reply") await handleAdminReplyInput(ctx, chatId, input.chatId, text);
  else if (input.kind === "admin-topup") await handleAdminTopupInput(ctx, chatId, input.userId, text);
  else if (input.kind === "wallet-amount") await handleWalletAmountInput(ctx, chatId, text);
  else await handleAdminInput(ctx, chatId, input.kind, text);
  return true;
}
