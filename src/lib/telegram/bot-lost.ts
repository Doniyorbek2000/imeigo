import { InlineKeyboard, type Bot, type Context } from "grammy";
import { normalizeUzPhone } from "../owner";
import { issueOtp, OTP_LENGTH, verifyOtp } from "../otp";
import { closeVerifiedReport, listPhonesByNumber, publishVerifiedReport } from "../phone-status";
import { otpMessage, sendSms } from "../sms";
import { getPartnerStore } from "../store";
import { notifyAdmins } from "./notify";
import { announceVerifiedStatus } from "./events";
import { BACK_TO_MENU, chatIdOf, clearPending, requireRole, setPending, tapped, type LostActor } from "./bot-kit";

/**
 * Lost/stolen by SMS code, for anyone in the bot: a number linked to the phone gets a code, and whoever
 * types it back may mark that phone stolen, lost or found. A store does the same with the customer's code.
 * With no linked number, a written appeal goes to the admins, who answer in the bot.
 */

const VERIFIED_TTL_MS = 15 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const SMS_PER_CHAT_PER_HOUR = 5;
const APPEALS_PER_CHAT_PER_HOUR = 3;
const APPEAL_MIN = 10;
const APPEAL_MAX = 1500;

// shortcut: in-memory like the pending inputs (single pm2 instance); move to the DB if the bot is scaled out.
const verified = new Map<string, { phone12: string; by: LostActor; at: number }>();
const sends = new Map<string, number[]>();

/** Counts an action for the chat; false once it hit `max` in the last hour. */
function allow(key: string, max: number): boolean {
  const now = Date.now();
  const recent = (sends.get(key) ?? []).filter((t) => now - t < HOUR_MS);
  if (recent.length >= max) return false;
  sends.set(key, [...recent, now]);
  return true;
}

function masked(phone12: string): string {
  return `+${phone12.slice(0, 5)} *** ** ${phone12.slice(10)}`;
}

function deviceName(p: { label?: string | null; brand: string | null; model: string | null }): string {
  return p.label || [p.brand, p.model].filter(Boolean).join(" ") || "Telefon";
}

const APPEAL_BUTTON = new InlineKeyboard().text("✍️ Adminga yozish", "l:appeal").row().text("⬅️ Menyu", "menu");

export function lostMenuRows(kb: InlineKeyboard, role: "USER" | "PARTNER" | "ADMIN" | null): InlineKeyboard {
  kb.text("🚨 Yo'qotdim / o'g'irlandi", "l:start").row();
  if (role === "PARTNER") kb.text("🔐 Mijoz telefoni holati (SMS-kod)", "l:store").row();
  return kb.text("✍️ Adminga yozish", "l:appeal").row();
}

async function askNumber(ctx: Context, by: LostActor): Promise<void> {
  const chatId = chatIdOf(ctx);
  if (!chatId) return;
  setPending(chatId, { kind: "lost-number", by });
  await ctx.reply(
    by === "store"
      ? "📞 Mijozning telefon raqamini yuboring (IMEI ga biriktirilgan raqam). Kod mijozga SMS bo'lib boradi — undan kodni so'raysiz.\n(Bekor qilish: /menu)"
      : "📞 Telefonga biriktirilgan raqamlardan birini yuboring: hisob raqamingiz, egasining raqami yoki ikkinchi SIM.\nIkki SIM bo'lsa, hozir qo'lingizda bor raqamni kiriting. Masalan: +998 90 123 45 67\n(Bekor qilish: /menu)",
  );
}

export function registerLostHandlers(bot: Bot): void {
  bot.callbackQuery("l:start", async (ctx) => {
    await tapped(ctx);
    await askNumber(ctx, "self");
  });

  bot.callbackQuery("l:store", async (ctx) => {
    await tapped(ctx);
    const who = await requireRole(ctx, ["PARTNER"]);
    if (!who) return;
    const store = who.partnerStoreId ? await getPartnerStore(who.partnerStoreId) : null;
    if (!store?.verified) {
      return void (await ctx.reply("⏳ Bu imkoniyat do'kon tasdiqlangandan keyin ochiladi.", { reply_markup: BACK_TO_MENU }));
    }
    await askNumber(ctx, "store");
  });

  bot.callbackQuery(/^l:([slf]):([\w-]{1,64})$/, async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => undefined);
    const chatId = chatIdOf(ctx);
    const session = chatId ? verified.get(chatId) : undefined;
    if (!chatId || !session || Date.now() - session.at > VERIFIED_TTL_MS) {
      if (chatId) verified.delete(chatId);
      return void (await ctx.reply("⌛ Tasdiqlash muddati tugadi. Qaytadan boshlang.", { reply_markup: new InlineKeyboard().text("🚨 Qaytadan", "l:start") }));
    }
    // The phone must still be linked to the number that was proven.
    const phone = (await listPhonesByNumber(session.phone12)).find((p) => p.id === ctx.match[2]);
    if (!phone) return void (await ctx.reply("Telefon topilmadi.", { reply_markup: BACK_TO_MENU }));

    let by = `Egasi, ${masked(session.phone12)} raqami orqali`;
    let store: { storeName: string; id: string } | null = null;
    if (session.by === "store") {
      const who = await requireRole(ctx, ["PARTNER"]);
      const s = who?.partnerStoreId ? await getPartnerStore(who.partnerStoreId) : null;
      if (!s?.verified) return;
      store = s;
      by = `"${s.storeName}" do'koni, mijoz kodi bilan (${masked(session.phone12)})`;
    }

    const action = ctx.match[1];
    if (action === "f") {
      const ok = await closeVerifiedReport(phone);
      await ctx.editMessageReplyMarkup().catch(() => undefined);
      await ctx.reply(ok ? "✅ Ariza yopildi, telefon yana \"Faol\"." : "Bu telefon bo'yicha ochiq ariza yo'q.", { reply_markup: BACK_TO_MENU });
      if (ok) await announceVerifiedStatus({ ownerUserId: phone.userId, device: phone, status: "FOUND", by });
      return;
    }
    const status = action === "s" ? "STOLEN" : "LOST";
    await publishVerifiedReport({
      phone,
      status,
      contact: `+${session.phone12}`,
      note: `SMS-kod bilan tasdiqlangan: ${by}`,
      storeName: store?.storeName ?? null,
      partnerStoreId: store?.id ?? null,
    });
    await ctx.editMessageReplyMarkup().catch(() => undefined);
    await ctx.reply(
      `✅ Holat o'zgardi: ${status === "STOLEN" ? "🔴 O'g'irlangan" : "🟠 Yo'qolgan"}\n${deviceName(phone)} · IMEI ${phone.imei}\nEndi uni tekshirgan har kim ogohlantiriladi. Topilsa, shu yerdan \"Topildi\" ni bosing.`,
      { reply_markup: new InlineKeyboard().text("✅ Topildi", `l:f:${phone.id}`).row().text("⬅️ Menyu", "menu") },
    );
    await announceVerifiedStatus({ ownerUserId: phone.userId, device: phone, status, by });
  });

  bot.callbackQuery("l:appeal", async (ctx) => {
    await tapped(ctx);
    const chatId = chatIdOf(ctx);
    if (!chatId) return;
    setPending(chatId, { kind: "appeal" });
    await ctx.reply(
      "✍️ Vaziyatni bitta xabarda yozing: IMEI (bilsangiz), telefon modeli, nima bo'lgani va siz bilan bog'lanish raqami. Admin shu chatda javob beradi.\n(Bekor qilish: /menu)",
    );
  });

  bot.callbackQuery(/^a:rp:(-?\d{1,20})$/, async (ctx) => {
    const target = await tapped(ctx);
    const chatId = chatIdOf(ctx);
    if (!chatId || !(await requireRole(ctx, ["ADMIN"]))) return;
    setPending(chatId, { kind: "admin-reply", chatId: target });
    await ctx.reply("↩️ Javobingizni yozing: u foydalanuvchiga bot orqali yuboriladi.\n(Bekor qilish: /menu)");
  });
}

/** Text answers for the steps above. */
export async function handleLostInput(
  ctx: Context,
  chatId: string,
  input: { kind: "lost-number"; by: LostActor } | { kind: "lost-code"; by: LostActor; phone12: string },
  text: string,
): Promise<void> {
  if (input.kind === "lost-number") {
    const phone12 = normalizeUzPhone(text);
    if (!phone12) return void (await ctx.reply("❌ Raqam noto'g'ri. Masalan: +998 90 123 45 67"));
    const phones = await listPhonesByNumber(phone12);
    if (phones.length === 0) {
      clearPending(chatId);
      return void (await ctx.reply(
        "Bu raqamga biriktirilgan telefon topilmadi. Boshqa raqamni sinab ko'ring yoki adminga yozing — u telefonni IMEI bo'yicha topib holatini o'zgartiradi.",
        { reply_markup: new InlineKeyboard().text("📞 Boshqa raqam", input.by === "store" ? "l:store" : "l:start").row().text("✍️ Adminga yozish", "l:appeal").row().text("⬅️ Menyu", "menu") },
      ));
    }
    if (!allow(`sms:${chatId}`, SMS_PER_CHAT_PER_HOUR)) {
      clearPending(chatId);
      return void (await ctx.reply("⏳ Bir soatda juda ko'p kod so'raldi. Keyinroq urinib ko'ring yoki adminga yozing.", { reply_markup: APPEAL_BUTTON }));
    }
    const issued = await issueOtp(phone12, "LOST");
    if ("error" in issued) {
      return void (await ctx.reply(
        issued.error === "CODE_COOLDOWN" ? "⏳ Kod hozirgina yuborildi. 1 daqiqadan so'ng qayta urinib ko'ring." : "⏳ Bu raqamga bir soatda juda ko'p kod yuborildi. Keyinroq urinib ko'ring.",
      ));
    }
    try {
      await sendSms(phone12, otpMessage(issued.code));
    } catch (err) {
      console.error("[bot-lost] sms failed", err instanceof Error ? err.message : err);
      clearPending(chatId);
      return void (await ctx.reply("⚠️ SMS yuborib bo'lmadi. Birozdan so'ng urinib ko'ring yoki adminga yozing.", { reply_markup: APPEAL_BUTTON }));
    }
    setPending(chatId, { kind: "lost-code", by: input.by, phone12 });
    return void (await ctx.reply(
      input.by === "store"
        ? `📩 ${masked(phone12)} raqamiga ${OTP_LENGTH} xonali kod yuborildi. Mijozdan kodni so'rab, shu yerga yozing (5 daqiqa amal qiladi).`
        : `📩 ${masked(phone12)} raqamiga ${OTP_LENGTH} xonali kod yuborildi. Kodni shu yerga yozing (5 daqiqa amal qiladi).`,
    ));
  }

  const ok = await verifyOtp(input.phone12, "LOST", text.trim());
  if (!ok) return void (await ctx.reply("❌ Kod noto'g'ri yoki eskirgan. Qayta yozing yoki /menu orqali yangi kod oling."));
  clearPending(chatId);
  verified.set(chatId, { phone12: input.phone12, by: input.by, at: Date.now() });
  const phones = await listPhonesByNumber(input.phone12);
  await ctx.reply(`✅ Raqam tasdiqlandi. Telefonni tanlang va holatini belgilang (${VERIFIED_TTL_MS / 60000} daqiqa ichida):`);
  for (const p of phones) {
    const open = p.reportState === "PENDING" || p.reportState === "PUBLISHED";
    const kb = new InlineKeyboard().text("🔴 O'g'irlandi", `l:s:${p.id}`).text("🟠 Yo'qoldi", `l:l:${p.id}`);
    if (open) kb.row().text("✅ Topildi", `l:f:${p.id}`);
    const state = open ? (p.reportStatus === "STOLEN" ? "🔴 O'g'irlangan" : "🟠 Yo'qolgan") : "🟢 Faol";
    await ctx.reply(`📱 ${deviceName(p)}\nIMEI: ${p.imei}${p.holderName ? `\n👤 ${p.holderName}` : ""}\nHozir: ${state}`, { reply_markup: kb });
  }
}

/** A user's appeal goes to every admin chat with a reply button. */
export async function handleAppealInput(ctx: Context, chatId: string, text: string): Promise<void> {
  const body = text.trim();
  if (body.length < APPEAL_MIN) return void (await ctx.reply(`Biroz batafsilroq yozing (kamida ${APPEAL_MIN} belgi).`));
  clearPending(chatId);
  if (!allow(`appeal:${chatId}`, APPEALS_PER_CHAT_PER_HOUR)) {
    return void (await ctx.reply("⏳ Murojaatingiz allaqachon yuborilgan. Admin javobini kuting.", { reply_markup: BACK_TO_MENU }));
  }
  const from = ctx.from;
  const who = [from?.first_name, from?.last_name].filter(Boolean).join(" ") || "Foydalanuvchi";
  await notifyAdmins(
    `✍️ Murojaat\n👤 ${who}${from?.username ? ` (@${from.username})` : ""}\n\n${body.slice(0, APPEAL_MAX)}`,
    new InlineKeyboard().text("↩️ Javob berish", `a:rp:${chatId}`),
  );
  await ctx.reply("✅ Murojaatingiz adminga yuborildi. Javob shu chatga keladi.", { reply_markup: BACK_TO_MENU });
}

/** The admin's answer to an appeal, delivered by the bot. */
export async function handleAdminReplyInput(ctx: Context, chatId: string, targetChatId: string, text: string): Promise<void> {
  clearPending(chatId);
  if (!(await requireRole(ctx, ["ADMIN"]))) return;
  try {
    await ctx.api.sendMessage(targetChatId, `📩 Administrator javobi:\n\n${text.trim().slice(0, APPEAL_MAX)}`, {
      reply_markup: new InlineKeyboard().text("✍️ Yana yozish", "l:appeal").text("⬅️ Menyu", "menu"),
    });
    await ctx.reply("✅ Javob yuborildi.", { reply_markup: BACK_TO_MENU });
  } catch {
    await ctx.reply("⚠️ Yuborib bo'lmadi: foydalanuvchi botni to'xtatgan bo'lishi mumkin.", { reply_markup: BACK_TO_MENU });
  }
}
