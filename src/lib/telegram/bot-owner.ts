import { InlineKeyboard, type Bot, type Context } from "grammy";
import { REPORT_LIMITS } from "../community-report";
import { findOwnedPhone, getUserPhone, listOwnedPhones, markOwnedPhoneFound, reportOwnedPhone } from "../owner";
import { hideHolderData } from "../holder-privacy";
import { BACK_TO_MENU, chatIdOf, clearPending, LIST_LIMIT, requireRole, setPending, tapped } from "./bot-kit";

const REPORT_STATE_UZ: Record<string, string> = {
  NONE: "🟢 Faol",
  PENDING: "🕓 Ariza tekshiruvda",
  PUBLISHED: "🔴 Yo'qolgan deb e'lon qilingan",
  REJECTED: "⚪ Ariza rad etilgan",
};

export function ownerMenuRows(kb: InlineKeyboard): InlineKeyboard {
  return kb.text("📱 Mening telefonlarim", "o:phones").row();
}

/** Phone owner: list saved phones, report one stolen/lost (admin reviews it), mark it found. */
export function registerOwnerHandlers(bot: Bot): void {
  bot.callbackQuery("o:phones", async (ctx) => {
    await tapped(ctx);
    const who = await requireRole(ctx, ["USER"]);
    if (!who) return;
    const { data: phones } = await listOwnedPhones(who.userId);
    if (phones.length === 0) {
      return void (await ctx.reply("Saqlangan telefon yo'q. Saytda yoki ilovada \"Mening telefonlarim\" bo'limida qo'shing.", { reply_markup: BACK_TO_MENU }));
    }
    for (const p of phones.slice(0, LIST_LIMIT).map(hideHolderData)) {
      const isOpen = p.reportState === "PENDING" || p.reportState === "PUBLISHED";
      await ctx.reply(
        [`📱 ${p.label || p.holderName || [p.brand, p.model].filter(Boolean).join(" ") || "Telefon"}`, p.imei && `IMEI: ${p.imei}`, REPORT_STATE_UZ[p.reportState] ?? p.reportState]
          .filter(Boolean)
          .join("\n"),
        {
          reply_markup: isOpen
            ? new InlineKeyboard().text("✅ Telefon topildi", `o:found:${p.id}`)
            : new InlineKeyboard().text("🚨 Yo'qolgan / o'g'irlangan", `o:lost:${p.id}`),
        },
      );
    }
  });

  bot.callbackQuery(/^o:lost:([\w-]{1,64})$/, async (ctx) => {
    const id = await tapped(ctx);
    if (!(await requireRole(ctx, ["USER"]))) return;
    await ctx.reply("Nima bo'ldi?", {
      reply_markup: new InlineKeyboard().text("🔴 O'g'irlandi", `o:ls:${id}`).text("🟠 Yo'qoldi", `o:ll:${id}`).row().text("Bekor qilish", "menu"),
    });
  });

  bot.callbackQuery(/^o:l([sl]):([\w-]{1,64})$/, async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => undefined);
    const chatId = chatIdOf(ctx);
    if (!chatId || !(await requireRole(ctx, ["USER"]))) return;
    setPending(chatId, { kind: "owner-report", phoneId: ctx.match[2], status: ctx.match[1] === "s" ? "STOLEN" : "LOST" });
    await ctx.reply(
      `📝 Qisqacha yozing: qachon, qayerda, qanday holatda (kamida ${REPORT_LIMITS.descriptionMin} belgi). Ariza admin tekshiruvidan so'ng bazada ko'rinadi.\n(Bekor qilish: /menu)`,
    );
  });

  bot.callbackQuery(/^o:found:([\w-]{1,64})$/, async (ctx) => {
    const id = await tapped(ctx);
    if (!(await requireRole(ctx, ["USER"]))) return;
    await ctx.reply("Telefon qo'lingizga qaytdimi? Ariza bazadan olib tashlanadi.", {
      reply_markup: new InlineKeyboard().text("✅ Ha, topildi", `o:foundok:${id}`).text("Bekor qilish", "menu"),
    });
  });

  bot.callbackQuery(/^o:foundok:([\w-]{1,64})$/, async (ctx) => {
    const id = await tapped(ctx);
    const who = await requireRole(ctx, ["USER"]);
    if (!who) return;
    const { data: phone } = await findOwnedPhone(who.userId, id);
    const ok = phone ? await markOwnedPhoneFound(phone) : false;
    await ctx.editMessageReplyMarkup().catch(() => undefined);
    await ctx.reply(ok ? "✅ Ariza yopildi, telefon yana \"Faol\"." : "Ochiq ariza topilmadi.", { reply_markup: BACK_TO_MENU });
  });
}

/** The description reply that completes a stolen/lost report. */
export async function handleOwnerReportInput(ctx: Context, chatId: string, phoneId: string, status: "STOLEN" | "LOST", text: string) {
  const who = await requireRole(ctx, ["USER"]);
  if (!who) return clearPending(chatId);
  const description = text.trim();
  if (description.length < REPORT_LIMITS.descriptionMin) {
    return void (await ctx.reply(`Biroz batafsilroq yozing (kamida ${REPORT_LIMITS.descriptionMin} belgi).`));
  }
  clearPending(chatId);
  const { data: phone } = await findOwnedPhone(who.userId, phoneId);
  if (!phone) return void (await ctx.reply("Telefon topilmadi.", { reply_markup: BACK_TO_MENU }));
  const result = await reportOwnedPhone({
    phone,
    ownerPhone: await getUserPhone(who.userId),
    userId: who.userId,
    status,
    description: description.slice(0, REPORT_LIMITS.descriptionMax),
    caseNumber: null,
  });
  await ctx.reply(
    result === "REPORTED"
      ? "✅ Ariza yuborildi. Admin tasdiqlagach telefon bazada xavfli deb ko'rsatiladi va sizga shu yerda xabar keladi."
      : "Bu telefon bo'yicha ochiq ariza allaqachon bor.",
    { reply_markup: BACK_TO_MENU },
  );
}
