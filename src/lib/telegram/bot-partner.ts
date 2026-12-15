import { InlineKeyboard, type Bot, type Context } from "grammy";
import { addPartnerRecord } from "../partner-records";
import { getPartnerDashboardData, markRecordPaidOff } from "../store";
import type { TelegramIdentity } from "./accounts";
import { BACK_TO_MENU, chatIdOf, clearPending, LIST_LIMIT, requireRole, setPending, tapped } from "./bot-kit";

const OPEN_STATUSES = new Set(["INSTALLMENT", "MDM_LOCKED"]);

export function partnerMenuRows(kb: InlineKeyboard): InlineKeyboard {
  return kb.text("📋 Nasiyadagi telefonlar", "p:recs").text("➕ Telefon qo'shish", "p:add").row().text("📊 Do'kon statistikasi", "p:stats").row();
}

async function requirePartner(ctx: Context): Promise<(TelegramIdentity & { partnerStoreId: string }) | null> {
  const who = await requireRole(ctx, ["PARTNER"]);
  if (!who) return null;
  if (!who.partnerStoreId) {
    await ctx.reply("Do'kon profili topilmadi.", { reply_markup: BACK_TO_MENU });
    return null;
  }
  return { ...who, partnerStoreId: who.partnerStoreId };
}

/** Partner store: list open installment records, mark one paid off, add a record step by step, stats. */
export function registerPartnerHandlers(bot: Bot): void {
  bot.callbackQuery("p:recs", async (ctx) => {
    await tapped(ctx);
    const who = await requirePartner(ctx);
    if (!who) return;
    const { data } = await getPartnerDashboardData(who.partnerStoreId);
    const open = data.records.filter((r) => OPEN_STATUSES.has(r.status));
    if (open.length === 0) return void (await ctx.reply("Nasiyadagi telefon yo'q.", { reply_markup: BACK_TO_MENU }));
    for (const r of open.slice(0, LIST_LIMIT)) {
      await ctx.reply(
        [
          `📱 ${[r.brand, r.model].filter(Boolean).join(" ") || "Telefon"}${r.moderationStatus === "PENDING" ? " · 🕓 tasdiq kutilmoqda" : ""}`,
          `IMEI: ${r.imei}`,
          r.contractNumber ? `📄 Shartnoma: ${r.contractNumber}` : null,
          `🔍 Tekshirilgan: ${r.checkCount} marta`,
        ]
          .filter(Boolean)
          .join("\n"),
        { reply_markup: new InlineKeyboard().text("✅ To'liq to'landi", `p:paid:${r.id}`) },
      );
    }
    if (open.length > LIST_LIMIT) await ctx.reply(`Yana ${open.length - LIST_LIMIT} ta: saytdagi kabinetda.`);
  });

  bot.callbackQuery(/^p:paid:([\w-]{1,64})$/, async (ctx) => {
    const id = await tapped(ctx);
    if (!(await requirePartner(ctx))) return;
    await ctx.reply("Nasiya to'liq yopilganini tasdiqlaysizmi? Xaridorlar telefonni \"Kredit yopilgan\" deb ko'radi.", {
      reply_markup: new InlineKeyboard().text("✅ Ha, to'landi", `p:paidok:${id}`).text("Bekor qilish", "menu"),
    });
  });

  bot.callbackQuery(/^p:paidok:([\w-]{1,64})$/, async (ctx) => {
    const id = await tapped(ctx);
    const who = await requirePartner(ctx);
    if (!who) return;
    const { data } = await markRecordPaidOff(id, who.partnerStoreId);
    await ctx.editMessageReplyMarkup().catch(() => undefined);
    await ctx.reply(data ? `✅ Kredit yopildi: ${data.imei}` : "Yozuv topilmadi.", { reply_markup: BACK_TO_MENU });
  });

  bot.callbackQuery("p:stats", async (ctx) => {
    await tapped(ctx);
    const who = await requirePartner(ctx);
    if (!who) return;
    const { data } = await getPartnerDashboardData(who.partnerStoreId);
    const count = (s: string) => data.records.filter((r) => r.status === s).length;
    await ctx.reply(
      [
        `🏪 ${data.store?.storeName ?? "Do'kon"}${data.store?.verified ? " ✅" : " · 🕓 tasdiq kutilmoqda"}`,
        `📋 Jami yozuvlar: ${data.records.length}`,
        `🟡 Nasiyada: ${count("INSTALLMENT")}  🟠 MDM blok: ${count("MDM_LOCKED")}`,
        `🔵 Kredit yopilgan: ${count("PAID_OFF")}`,
        `🔍 Xaridorlar tekshiruvi: ${data.totalChecks}`,
      ].join("\n"),
      { reply_markup: BACK_TO_MENU },
    );
  });

  bot.callbackQuery("p:add", async (ctx) => {
    await tapped(ctx);
    const chatId = chatIdOf(ctx);
    if (!chatId || !(await requirePartner(ctx))) return;
    setPending(chatId, { kind: "partner-add", step: "imei" });
    await ctx.reply("📲 Nasiyaga berilgan telefonning 15 xonali IMEI raqamini yuboring.\n(Bekor qilish: /menu)");
  });
}

/** Text replies while adding a record: IMEI first, then the contract number ("-" to skip). */
export async function handlePartnerAddInput(ctx: Context, chatId: string, step: "imei" | "contract", imei: string | undefined, text: string) {
  const who = await requirePartner(ctx);
  if (!who) return clearPending(chatId);
  if (step === "imei") {
    const digits = text.replace(/\D/g, "");
    if (digits.length !== 15) return void (await ctx.reply("IMEI 15 ta raqamdan iborat bo'lishi kerak. Qaytadan yuboring."));
    setPending(chatId, { kind: "partner-add", step: "contract", imei: digits });
    return void (await ctx.reply("📄 Shartnoma raqamini yuboring (yo'q bo'lsa \"-\" yuboring)."));
  }
  clearPending(chatId);
  const { data } = await getPartnerDashboardData(who.partnerStoreId);
  if (!data.store) return void (await ctx.reply("Do'kon profili topilmadi."));
  const contract = text.trim() === "-" ? "" : text.trim().slice(0, 60);
  const result = await addPartnerRecord(data.store, who.userId, { imei: imei ?? "", contractNumber: contract }, "INSTALLMENT");
  const noFunds = "error" in result && result.error === "INSUFFICIENT_FUNDS";
  await ctx.reply(
    "error" in result
      ? noFunds
        ? "💳 Hamyonda mablag' yetarli emas. Hamyonni to'ldiring (Payme yoki Click) va qayta qo'shing."
        : result.error === "DUPLICATE"
          ? "ℹ️ Bu IMEI do'koningizda allaqachon ochiq yozuv sifatida bor. Qayta qo'shilmadi, pul yechilmadi."
          : "❌ IMEI noto'g'ri (Luhn nazorati mos kelmadi). Qaytadan: ➕ Telefon qo'shish."
      : `✅ Qo'shildi: ${result.record.imei}${data.store.verified ? "" : "\n🕓 Do'koningiz tasdiqlangach bazada ko'rinadi."}`,
    { reply_markup: noFunds ? new InlineKeyboard().text("💳 Hamyonni to'ldirish", "w:show").row().text("⬅️ Menyu", "menu") : BACK_TO_MENU },
  );
}
