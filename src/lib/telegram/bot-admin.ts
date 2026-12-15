import { InlineKeyboard, type Bot } from "grammy";
import { decideApproval } from "../admin-approval";
import { listOpenDisputes, resolveDispute } from "../disputes";
import { getAdminCounts } from "../admin-users";
import { getAdminOverview } from "../store";
import { BACK_TO_MENU, LIST_LIMIT, requireRole, tapped } from "./bot-kit";
import { moderateReport, verifyPartner } from "./events";

export function adminMenuRows(kb: InlineKeyboard): InlineKeyboard {
  return kb
    .text("📊 Statistika", "a:stats")
    .text("🕓 Arizalar", "a:rep")
    .row()
    .text("🏪 Do'konlarni tasdiqlash", "a:prt")
    .text("⚖️ E'tirozlar", "a:dsp")
    .row();
}

/** Admin: stats, report moderation, store verification, disputes — the same actions as /admin. */
export function registerAdminHandlers(bot: Bot): void {
  bot.callbackQuery("a:stats", async (ctx) => {
    await tapped(ctx);
    if (!(await requireRole(ctx, ["ADMIN"]))) return;
    const [{ data }, c] = await Promise.all([getAdminOverview(), getAdminCounts()]);
    const s = data.stats;
    await ctx.reply(
      [
        "📊 IMEGO statistikasi",
        `🔍 Bugungi tekshiruvlar: ${s.checksToday}`,
        `🛑 Xavfli telefonlar aniqlangan: ${s.flaggedDevicesPrevented}`,
        `🕓 Kutilayotgan arizalar: ${s.pendingCount}`,
        `🏪 Tasdiqlangan do'konlar: ${s.activePartners} / ${data.partners.length}`,
        `👥 Foydalanuvchilar: ${c.users} (bugun +${c.usersToday}) · 📱 telefonlar: ${c.phones}`,
        `📢 Ochiq "topilgan" xabarlari: ${c.openFound} · 🖼 faol reklamalar: ${c.activeBanners}`,
      ].join("\n"),
      { reply_markup: BACK_TO_MENU },
    );
  });

  bot.callbackQuery("a:rep", async (ctx) => {
    await tapped(ctx);
    if (!(await requireRole(ctx, ["ADMIN"]))) return;
    const { data } = await getAdminOverview();
    if (data.pendingReports.length === 0) return void (await ctx.reply("✅ Kutilayotgan ariza yo'q.", { reply_markup: BACK_TO_MENU }));
    for (const r of data.pendingReports.slice(0, LIST_LIMIT)) {
      await ctx.reply(
        [
          `🕓 ${r.status} · ${r.sourceType === "PARTNER" ? r.storeName ?? "Do'kon" : "Fuqaro arizasi"}`,
          `📱 ${[r.brand, r.model].filter(Boolean).join(" ") || "Telefon"}`,
          `IMEI: ${r.imei}`,
          r.contactInfo ? `📞 ${r.contactInfo}` : null,
          r.description ? `📝 ${r.description.slice(0, 300)}` : null,
        ]
          .filter(Boolean)
          .join("\n"),
        { reply_markup: new InlineKeyboard().text("✅ Tasdiqlash", `a:ok:${r.id}`).text("❌ Rad etish", `a:no:${r.id}`) },
      );
    }
    if (data.pendingReports.length > LIST_LIMIT) await ctx.reply(`Yana ${data.pendingReports.length - LIST_LIMIT} ta: saytdagi admin panelda.`);
  });

  bot.callbackQuery(/^a:(ok|no):([\w-]{1,64})$/, async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => undefined);
    if (!(await requireRole(ctx, ["ADMIN"]))) return;
    const approve = ctx.match[1] === "ok";
    const { data } = await moderateReport(ctx.match[2], approve ? "APPROVE" : "REJECT");
    await ctx.editMessageReplyMarkup().catch(() => undefined);
    await ctx.reply(data ? (approve ? `✅ Tasdiqlandi: ${data.imei}` : `❌ Rad etildi: ${data.imei}`) : "Ariza topilmadi.");
  });

  // Admin sign-in approval (src/lib/admin-approval.ts): only an admin chat can let a password sign-in through.
  bot.callbackQuery(/^a2f:(ok|no):([\w-]{22})$/, async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => undefined);
    if (!(await requireRole(ctx, ["ADMIN"]))) return;
    const result = decideApproval(ctx.match[2], ctx.match[1] === "ok");
    await ctx.editMessageReplyMarkup().catch(() => undefined);
    await ctx.reply(
      result === "APPROVED"
        ? "✅ Kirishga ruxsat berildi."
        : result === "DENIED"
          ? "❌ Kirish rad etildi. Kimdir to'g'ri parolni bilmoqda: parolni darhol almashtiring."
          : "⌛ Bu so'rov eskirgan yoki allaqachon hal qilingan.",
    );
  });

  bot.callbackQuery("a:prt", async (ctx) => {
    await tapped(ctx);
    if (!(await requireRole(ctx, ["ADMIN"]))) return;
    const { data } = await getAdminOverview();
    const waiting = data.partners.filter((p) => !p.verified);
    if (waiting.length === 0) return void (await ctx.reply("✅ Tasdiq kutayotgan do'kon yo'q.", { reply_markup: BACK_TO_MENU }));
    for (const p of waiting.slice(0, LIST_LIMIT)) {
      await ctx.reply(
        [`🏪 ${p.storeName} (${p.city})`, p.legalName ? `🏢 ${p.legalName}` : null, `📞 ${p.phone}`, p.taxId ? `STIR/JShShIR: ${p.taxId}` : null, `👤 ${p.ownerName} · ${p.ownerEmail}`, `📋 Yozuvlar: ${p.recordCount}`]
          .filter(Boolean)
          .join("\n"),
        { reply_markup: new InlineKeyboard().text("✅ Tasdiqlash", `a:ver:${p.id}`) },
      );
    }
  });

  bot.callbackQuery(/^a:ver:([\w-]{1,64})$/, async (ctx) => {
    const id = await tapped(ctx);
    if (!(await requireRole(ctx, ["ADMIN"]))) return;
    const { data } = await verifyPartner(id, true);
    await ctx.editMessageReplyMarkup().catch(() => undefined);
    await ctx.reply(data ? `✅ "${data.storeName}" tasdiqlandi.` : "Do'kon topilmadi.");
  });

  bot.callbackQuery("a:dsp", async (ctx) => {
    await tapped(ctx);
    if (!(await requireRole(ctx, ["ADMIN"]))) return;
    const { data } = await listOpenDisputes();
    if (data.length === 0) return void (await ctx.reply("✅ Ochiq e'tiroz yo'q.", { reply_markup: BACK_TO_MENU }));
    for (const d of data.slice(0, LIST_LIMIT)) {
      await ctx.reply(
        [`⚖️ IMEI: ${d.imei}`, d.storeName ? `🏪 ${d.storeName} · ${d.recordStatus ?? ""}` : null, `📞 ${d.phone}`, `📝 ${d.message.slice(0, 400)}`].filter(Boolean).join("\n"),
        { reply_markup: new InlineKeyboard().text("✔️ Hal qilindi", `a:res:${d.id}`) },
      );
    }
  });

  bot.callbackQuery(/^a:res:([\w-]{1,64})$/, async (ctx) => {
    const id = await tapped(ctx);
    if (!(await requireRole(ctx, ["ADMIN"]))) return;
    const { data: ok } = await resolveDispute(id);
    await ctx.editMessageReplyMarkup().catch(() => undefined);
    await ctx.reply(ok ? "✔️ E'tiroz yopildi." : "E'tiroz topilmadi.");
  });
}
