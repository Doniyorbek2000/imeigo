import { InlineKeyboard, type Bot, type Context } from "grammy";
import { getAdminCounts, listAdminUsers, lookupImeiForAdmin, type AdminUserRow } from "../admin-users";
import { BANNER_MAX_BYTES, createBannerFromUpload, deleteBanner, listBanners, moveBanner, updateBanner } from "../banners";
import { closeFoundReport, listFoundReports } from "../found";
import { validateImeiLuhn } from "../luhn";
import { adminSetImeiStatus, type AdminStatus } from "../phone-status";
import { adminTopUp } from "../wallet";
import { notifyUser } from "./notify";
import { announceAdminStatus } from "./events";
import { BACK_TO_MENU, chatIdOf, clearPending, LIST_LIMIT, requireRole, setPending, takePending, tapped } from "./bot-kit";

/** Admin sections beyond moderation: people, one IMEI's full picture, finder messages and home-screen ads. */

const ROLE_UZ: Record<AdminUserRow["role"], string> = { USER: "Telefon egasi", PARTNER: "Do'kon", ADMIN: "Admin" };

const STATUS_BY_CODE: Record<string, AdminStatus> = { s: "STOLEN", l: "LOST", i: "INSTALLMENT", m: "MDM_LOCKED", c: "CLEAN" };

function statusKeyboard(imei: string): InlineKeyboard {
  return new InlineKeyboard()
    .text("🔴 O'g'irlangan", `a:st:${imei}:s`)
    .text("🟠 Yo'qolgan", `a:st:${imei}:l`)
    .row()
    .text("💳 Kredit / nasiya", `a:st:${imei}:i`)
    .text("🔒 Do'kon bloki", `a:st:${imei}:m`)
    .row()
    .text("🟢 Faolsizlantirish (tozalash)", `a:st:${imei}:c`)
    .row()
    .text("⬅️ Menyu", "menu");
}

const BANNER_ERRORS: Record<string, string> = {
  BAD_IMAGE: "Rasm PNG, JPG yoki WebP bo'lsin.",
  TOO_LARGE: "Rasm 2 MB dan oshmasin.",
  BAD_LINK: "Havola https://… yoki /yo'l ko'rinishida bo'lsin.",
  LIMIT: "Ko'pi bilan 10 ta reklama: avval bittasini o'chiring.",
};

export function adminExtraMenuRows(kb: InlineKeyboard): InlineKeyboard {
  return kb
    .text("👥 Foydalanuvchilar", "a:usr")
    .text("🔎 Qidirish", "a:usq")
    .row()
    .text("📱 IMEI ma'lumoti", "a:imi")
    .text("📢 Topilganlar", "a:fnd")
    .row()
    .text("🖼 Reklamalar", "a:ads")
    .row();
}

function userCard(u: AdminUserRow): string {
  const phones = u.phones.slice(0, 5).map((p) => `   • ${p.imei}${p.label || p.model ? ` (${p.label ?? p.model})` : ""}${p.holderName ? ` — egasi: ${p.holderName}${p.holderPhone ? `, ${p.holderPhone}` : ""}` : ""}${p.reported ? " ⚠️" : ""}`);
  return [
    `👤 ${u.name} · ${ROLE_UZ[u.role]}${u.telegramLinked ? " · 🤖" : ""}`,
    u.phone ? `📞 ${u.phone}` : null,
    u.email ? `✉️ ${u.email}` : null,
    u.storeName ? `🏪 ${u.storeName}` : null,
    u.role !== "ADMIN" ? `💳 Hamyon: ${u.walletBalance.toLocaleString("ru-RU")} so'm` : null,
    `🗓 ${u.createdAt.slice(0, 16).replace("T", " ")}`,
    u.phones.length ? `📱 Telefonlari (${u.phones.length}):\n${phones.join("\n")}${u.phones.length > 5 ? "\n   …" : ""}` : null,
  ]
    .filter(Boolean)
    .join("\n");
}

async function sendUsers(ctx: Context, users: AdminUserRow[], empty: string): Promise<void> {
  if (users.length === 0) return void (await ctx.reply(empty, { reply_markup: BACK_TO_MENU }));
  // One message per batch keeps the chat readable; Telegram caps a message at 4096 characters.
  let batch = "";
  for (const u of users.slice(0, LIST_LIMIT)) {
    const card = userCard(u);
    if (batch.length + card.length > 3800) {
      await ctx.reply(batch);
      batch = "";
    }
    batch += `${batch ? "\n\n" : ""}${card}`;
  }
  const kb = new InlineKeyboard();
  for (const u of users.slice(0, LIST_LIMIT).filter((x) => x.role !== "ADMIN")) kb.text(`💳 ${u.name.slice(0, 24)}`, `a:wl:${u.id}`).row();
  await ctx.reply(batch, { reply_markup: kb.text("⬅️ Menyu", "menu") });
}

async function sendBannerList(ctx: Context): Promise<void> {
  const banners = await listBanners(false);
  await ctx.reply(
    banners.length ? `🖼 Reklamalar: ${banners.length} / 10\nBosh ekranda tartib bo'yicha ko'rinadi.` : "🖼 Hozircha reklama yo'q: bosh ekranda standart banner chiqadi.",
    { reply_markup: new InlineKeyboard().text("➕ Reklama qo'shish", "a:adn").row().text("⬅️ Menyu", "menu") },
  );
  for (const [i, b] of banners.entries()) {
    const kb = new InlineKeyboard()
      .text(b.active ? "🙈 Yashirish" : "👁 Ko'rsatish", `a:adt:${b.id}`)
      .text("⬆️", `a:adu:${b.id}`)
      .text("⬇️", `a:add:${b.id}`)
      .text("🗑", `a:adx:${b.id}`);
    await ctx.reply(`${i + 1}. ${b.title ?? "Sarlavhasiz"} · ${b.active ? "ko'rinmoqda" : "yashirilgan"}\n🔗 ${b.linkUrl ?? "havolasiz"}`, { reply_markup: kb });
  }
}

export function registerAdminExtraHandlers(bot: Bot): void {
  bot.callbackQuery(/^a:wl:([\w-]{1,64})$/, async (ctx) => {
    const userId = await tapped(ctx);
    const chatId = chatIdOf(ctx);
    if (!chatId || !(await requireRole(ctx, ["ADMIN"]))) return;
    setPending(chatId, { kind: "admin-topup", userId });
    await ctx.reply("💳 Hamyonga qancha so'm qo'shilsin? Faqat raqam (ayirish uchun minus bilan, masalan -5000).\n(Bekor qilish: /menu)");
  });

  // Admin override by IMEI: the new status replaces every open record, so a check shows one answer.
  bot.callbackQuery(/^a:st:(\d{15}):([slimc])$/, async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => undefined);
    const who = await requireRole(ctx, ["ADMIN"]);
    if (!who) return;
    const imei = ctx.match[1];
    const status = STATUS_BY_CODE[ctx.match[2]];
    const { closed, ownerIds } = await adminSetImeiStatus(imei, status, who.name);
    await announceAdminStatus(ownerIds, imei, status);
    await ctx.editMessageReplyMarkup().catch(() => undefined);
    await ctx.reply(
      status === "CLEAN"
        ? `✅ IMEI ${imei}: ${closed} ta ochiq yozuv yopildi, telefon toza ko'rinadi.`
        : `✅ IMEI ${imei} holati o'rnatildi: ${status}.${closed ? ` Oldingi ${closed} ta yozuv yopildi.` : ""}`,
      { reply_markup: BACK_TO_MENU },
    );
  });

  bot.callbackQuery("a:usr", async (ctx) => {
    await tapped(ctx);
    if (!(await requireRole(ctx, ["ADMIN"]))) return;
    const [c, users] = await Promise.all([getAdminCounts(), listAdminUsers({ limit: LIST_LIMIT })]);
    await ctx.reply(
      [
        "👥 Foydalanuvchilar",
        `Jami: ${c.users} (bugun +${c.usersToday})`,
        `📱 Telefon egalari: ${c.owners} · saqlangan telefonlar: ${c.phones}`,
        `🏪 Do'konlar: ${c.stores} · 🛡 adminlar: ${c.admins}`,
        `🤖 Telegram ulangan: ${c.telegramLinked}`,
        "",
        `Oxirgi ${Math.min(LIST_LIMIT, users.length)} ta ro'yxatdan o'tgan:`,
      ].join("\n"),
    );
    await sendUsers(ctx, users, "Hali hech kim ro'yxatdan o'tmagan.");
  });

  bot.callbackQuery("a:usq", async (ctx) => {
    await tapped(ctx);
    if (!(await requireRole(ctx, ["ADMIN"]))) return;
    const chatId = chatIdOf(ctx);
    if (!chatId) return;
    setPending(chatId, { kind: "admin-user-search" });
    await ctx.reply("🔎 Ism, telefon raqami, email, do'kon nomi yoki IMEI yuboring:", { reply_markup: BACK_TO_MENU });
  });

  bot.callbackQuery("a:imi", async (ctx) => {
    await tapped(ctx);
    if (!(await requireRole(ctx, ["ADMIN"]))) return;
    const chatId = chatIdOf(ctx);
    if (!chatId) return;
    setPending(chatId, { kind: "admin-imei" });
    await ctx.reply("📱 15 xonali IMEI yuboring: bazadagi yozuvlar, kim saqlagan, topilgan xabarlari va tekshiruvlar soni chiqadi.", {
      reply_markup: BACK_TO_MENU,
    });
  });

  bot.callbackQuery("a:fnd", async (ctx) => {
    await tapped(ctx);
    if (!(await requireRole(ctx, ["ADMIN"]))) return;
    const reports = await listFoundReports("OPEN", LIST_LIMIT);
    if (reports.length === 0) return void (await ctx.reply("✅ Ochiq \"topilgan telefon\" xabari yo'q.", { reply_markup: BACK_TO_MENU }));
    for (const r of reports) {
      await ctx.reply(
        [
          `📢 IMEI: ${r.imei}${r.recordStatus ? ` · ${[r.brand, r.model].filter(Boolean).join(" ") || "yo'qolgan"}` : " · bazada yo'qolgan emas"}`,
          `Topgan: ${r.finderName}${r.finderPhone ? ` · 📞 ${r.finderPhone}` : ""}`,
          r.ownerName || r.ownerPhone ? `Egasi: ${r.ownerName ?? "hisobsiz"}${r.ownerPhone ? ` · 📞 ${r.ownerPhone}` : ""}` : null,
          r.message ? `📝 ${r.message.slice(0, 300)}` : null,
        ]
          .filter(Boolean)
          .join("\n"),
        { reply_markup: new InlineKeyboard().text("✔️ Hal qilindi", `a:fcl:${r.id}`) },
      );
    }
  });

  bot.callbackQuery(/^a:fcl:([\w-]{1,64})$/, async (ctx) => {
    const id = await tapped(ctx);
    if (!(await requireRole(ctx, ["ADMIN"]))) return;
    const ok = await closeFoundReport(id);
    await ctx.editMessageReplyMarkup().catch(() => undefined);
    await ctx.reply(ok ? "✔️ Xabar yopildi." : "Xabar topilmadi yoki allaqachon yopilgan.");
  });

  bot.callbackQuery("a:ads", async (ctx) => {
    await tapped(ctx);
    if (!(await requireRole(ctx, ["ADMIN"]))) return;
    await sendBannerList(ctx);
  });

  bot.callbackQuery("a:adn", async (ctx) => {
    await tapped(ctx);
    if (!(await requireRole(ctx, ["ADMIN"]))) return;
    const chatId = chatIdOf(ctx);
    if (!chatId) return;
    setPending(chatId, { kind: "admin-banner" });
    await ctx.reply(
      "🖼 Reklama rasmini yuboring (1200×600 tavsiya, 2 MB gacha).\nIzohga (caption) havola yozing, xohlasangiz sarlavha ham: \"Sarlavha | https://havola\".",
      { reply_markup: BACK_TO_MENU },
    );
  });

  bot.callbackQuery(/^a:ad([tudx]):([\w-]{1,64})$/, async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => undefined);
    if (!(await requireRole(ctx, ["ADMIN"]))) return;
    const [action, id] = [ctx.match[1], ctx.match[2]];
    if (action === "x") {
      await ctx.reply("🗑 Reklama butunlay o'chirilsinmi? Bu qaytarib bo'lmaydi.", {
        reply_markup: new InlineKeyboard().text("🗑 Ha, o'chirish", `a:adX:${id}`).text("Bekor qilish", "a:ads"),
      });
      return;
    }
    if (action === "t") {
      const current = (await listBanners(false)).find((b) => b.id === id);
      if (current) await updateBanner(id, { active: !current.active });
    } else {
      await moveBanner(id, action === "u" ? "up" : "down");
    }
    await sendBannerList(ctx);
  });

  bot.callbackQuery(/^a:adX:([\w-]{1,64})$/, async (ctx) => {
    const id = await tapped(ctx);
    if (!(await requireRole(ctx, ["ADMIN"]))) return;
    const ok = await deleteBanner(id);
    await ctx.editMessageReplyMarkup().catch(() => undefined);
    await ctx.reply(ok ? "🗑 Reklama o'chirildi." : "Reklama topilmadi.");
    await sendBannerList(ctx);
  });

  // The ad image arrives as a photo (compressed) or as a document (original file).
  bot.on(["message:photo", "message:document"], async (ctx) => {
    const chatId = chatIdOf(ctx);
    if (!chatId) return;
    const input = takePending(chatId);
    if (input?.kind !== "admin-banner") return;
    if (!(await requireRole(ctx, ["ADMIN"]))) return;
    const photo = ctx.message.photo?.at(-1);
    const doc = ctx.message.document;
    const fileId = photo?.file_id ?? doc?.file_id;
    const size = photo?.file_size ?? doc?.file_size ?? 0;
    if (!fileId) return;
    if (size > BANNER_MAX_BYTES) return void (await ctx.reply(BANNER_ERRORS.TOO_LARGE));

    const bytes = await downloadTelegramFile(ctx, fileId);
    if (!bytes) return void (await ctx.reply("Rasmni yuklab bo'lmadi. Qayta yuboring."));
    const caption = (ctx.message.caption ?? "").trim();
    const [title, link] = caption.includes("|") ? caption.split("|").map((s) => s.trim()) : /^(https?:\/\/|\/)/.test(caption) ? ["", caption] : [caption, ""];
    const result = await createBannerFromUpload({ bytes, title, linkUrl: link });
    if ("error" in result) return void (await ctx.reply(`❌ ${BANNER_ERRORS[result.error]}`));
    clearPending(chatId);
    await ctx.reply("✅ Reklama qo'shildi va bosh ekranda ko'rinmoqda.");
    await sendBannerList(ctx);
  });
}

/** Downloads a file the admin sent (bot API getFile + file URL). Null on any failure or if it is too large. */
async function downloadTelegramFile(ctx: Context, fileId: string): Promise<Uint8Array | null> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) return null;
  try {
    const file = await ctx.api.getFile(fileId);
    if (!file.file_path) return null;
    const res = await fetch(`https://api.telegram.org/file/bot${token}/${file.file_path}`);
    if (!res.ok) return null;
    const buf = new Uint8Array(await res.arrayBuffer());
    return buf.length > BANNER_MAX_BYTES ? null : buf;
  } catch (err) {
    console.error("[telegram-bot] file download failed", err instanceof Error ? err.message : err);
    return null;
  }
}

/** Text replies to the admin's open questions (user search, IMEI lookup); the question closes once answered. */
export async function handleAdminInput(ctx: Context, chatId: string, kind: "admin-user-search" | "admin-imei" | "admin-banner", text: string): Promise<void> {
  clearPending(chatId);
  if (!(await requireRole(ctx, ["ADMIN"]))) return;
  if (kind === "admin-banner") {
    // Still waiting for the picture: keep the question open.
    setPending(chatId, { kind: "admin-banner" });
    return void (await ctx.reply("🖼 Rasm yuboring (matn emas). Bekor qilish uchun ⬅️ Menyu.", { reply_markup: BACK_TO_MENU }));
  }
  if (kind === "admin-user-search") {
    const users = await listAdminUsers({ q: text, limit: LIST_LIMIT });
    return sendUsers(ctx, users, "Hech kim topilmadi.");
  }
  const luhn = validateImeiLuhn(text);
  if (!luhn.isValid) {
    setPending(chatId, { kind: "admin-imei" });
    return void (await ctx.reply("❌ IMEI noto'g'ri. 15 xonali raqamni qayta yuboring.", { reply_markup: BACK_TO_MENU }));
  }
  const info = await lookupImeiForAdmin(luhn.normalized);
  const lines = [
    `📱 IMEI: ${luhn.normalized}`,
    `🔍 Tekshirilgan: ${info.checks} marta`,
    "",
    info.records.length
      ? `📋 Yozuvlar:\n${info.records
          .map((r) => `• ${r.status} · ${r.moderationStatus} · ${r.storeName ?? r.sourceType}${r.contactInfo ? ` · 📞 ${r.contactInfo}` : ""} · ${r.createdAt.slice(0, 10)}`)
          .join("\n")}`
      : "📋 Bazada yozuv yo'q.",
    info.owners.length
      ? `👤 Saqlaganlar:\n${info.owners
          .map((o) => `• ${o.name}${o.phone ? ` · ${o.phone}` : ""}${o.holderName ? ` (egasi: ${o.holderName}${o.holderPhone ? `, ${o.holderPhone}` : ""})` : ""}${o.backupPhone ? ` · 2-SIM: ${o.backupPhone}` : ""}`)
          .join("\n")}`
      : "👤 Hech kim saqlamagan.",
    info.found.length ? `📢 Topilgan xabarlari:\n${info.found.map((f) => `• ${f.finderName} · ${f.finderPhone} · ${f.status} · ${f.createdAt.slice(0, 10)}`).join("\n")}` : null,
  ].filter((l) => l !== null);
  await ctx.reply(`${lines.join("\n")}\n\n⚙️ Holatni o'zgartirish:`, { reply_markup: statusKeyboard(luhn.normalized) });
}

/** Amount reply for an admin wallet top-up; the account owner is told on Telegram. */
export async function handleAdminTopupInput(ctx: Context, chatId: string, userId: string, text: string): Promise<void> {
  clearPending(chatId);
  const who = await requireRole(ctx, ["ADMIN"]);
  if (!who) return;
  const amount = Number(text.replace(/[\s,]/g, ""));
  const result = await adminTopUp(userId, amount, who.name, "Admin orqali");
  if ("error" in result) return void (await ctx.reply("❌ Summa butun son bo'lsin (1 dan 10 000 000 gacha).", { reply_markup: BACK_TO_MENU }));
  if (!result.ok) return void (await ctx.reply(`❌ Balansda buncha mablag' yo'q (${result.balance} so'm).`, { reply_markup: BACK_TO_MENU }));
  await ctx.reply(`✅ Bajarildi. Yangi balans: ${result.balance.toLocaleString("ru-RU")} so'm.`, { reply_markup: BACK_TO_MENU });
  await notifyUser(userId, `💳 Hamyoningiz ${amount > 0 ? "to'ldirildi" : "tuzatildi"}: ${amount > 0 ? "+" : ""}${amount.toLocaleString("ru-RU")} so'm.\nBalans: ${result.balance.toLocaleString("ru-RU")} so'm.`);
}
