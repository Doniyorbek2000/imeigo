import { InlineKeyboard, type Bot, type Context } from "grammy";
import { findChatIdentity } from "./accounts";
import { BACK_TO_MENU, chatIdOf, screen, som, tapped } from "./bot-kit";
import { mdmCall, type MdmActor, type MdmCommand, type MdmIdentity } from "./mdm-client";

const UNAVAILABLE = "⚠️ Nasiya paneli hozir javob bermayapti. Birozdan so'ng urinib ko'ring.";
const STATUS_UZ: Record<string, string> = { ACTIVE: "🟢 Faol", WARNING: "🟡 Ogohlantirilgan", LOCKED: "🔒 Bloklangan", PAID_OFF: "🔵 Yopilgan" };
const COMMAND_DONE: Record<MdmCommand, string> = {
  LOCK: "🔒 Bloklash buyrug'i yuborildi. Telefon internetga ulanganda bloklanadi.",
  UNLOCK: "🔓 Blokdan chiqarish buyrug'i yuborildi.",
  SEND_REMINDER: "🔔 Mijozga to'lov eslatmasi yuborildi.",
};

export function mdmMenuRows(kb: InlineKeyboard, who: MdmIdentity): InlineKeyboard {
  if (who.role === "SUPER_ADMIN") return kb.text("📊 Nasiya tizimi", "m:stats").text("🏪 Nasiya do'konlari", "m:stores").row();
  return kb.text("💸 Qarzdorlar", "m:debt").text("📊 Nasiya statistikasi", "m:stats").row();
}

/**
 * The chat's installment-panel login: one it linked itself (m_ token), else the one its web store account
 * opened through the cabinet's "Nasiya savdo" button (one store account). Null when the panel is unreachable.
 */
export async function resolveMdm(chatId: string): Promise<{ actor: MdmActor; identity: MdmIdentity | null } | null> {
  const own = await mdmCall("me", chatId, {});
  if (!own) return null;
  if (own.identity) return { actor: chatId, identity: own.identity };
  const web = await findChatIdentity(chatId);
  if (web?.role !== "PARTNER") return { actor: chatId, identity: null };
  const actor = { webUserId: web.userId };
  const viaWeb = await mdmCall("me", actor, {});
  return viaWeb ? { actor, identity: viaWeb.identity } : null;
}

/** Who acts on the panel for this tap; replies with the reason and returns null when nobody can. */
async function actorFor(ctx: Context): Promise<{ actor: MdmActor; who: MdmIdentity } | null> {
  const chatId = chatIdOf(ctx);
  const res = chatId ? await resolveMdm(chatId) : null;
  if (!res) await ctx.reply(UNAVAILABLE, { reply_markup: BACK_TO_MENU });
  else if (!res.identity) {
    await ctx.reply("🔗 Nasiya savdo hali ochilmagan: saytdagi do'kon kabinetida \"Nasiya panelini ochish\" tugmasini bir marta bosing.", {
      reply_markup: BACK_TO_MENU,
    });
  }
  return res?.identity ? { actor: res.actor, who: res.identity } : null;
}

/** Installment (NasiyaGuard) stores: debtors with lock/unlock/remind/payment buttons; super admin: stats and store approval. */
export function registerMdmHandlers(bot: Bot): void {
  bot.callbackQuery("m:debt", async (ctx) => {
    await tapped(ctx);
    const me = await actorFor(ctx);
    if (!me) return;
    const res = await mdmCall("debtors", me.actor, {});
    if (!res) return void (await ctx.reply(UNAVAILABLE));
    if (res.debtors.length === 0) return void (await screen(ctx, "✅ Muddati o'tgan to'lov yo'q."));
    for (const d of res.debtors) {
      const kb = new InlineKeyboard();
      // An iPhone takes no commands from the store.
      if (d.platform !== "IOS") {
        kb.text("🔔 Eslatma", `m:cmd:SEND_REMINDER:${d.id}`)
          .text(d.status === "LOCKED" ? "🔓 Ochish" : "🔒 Bloklash", `m:cmd:${d.status === "LOCKED" ? "UNLOCK" : "LOCK"}:${d.id}`)
          .row();
      }
      kb.text("💵 To'lov qabul qilindi", `m:pay:${d.id}`);
      await ctx.reply(
        [
          `👤 ${d.customerName} · 📞 ${d.customerPhone}`,
          `📱 ${d.model} · IMEI ${d.imei}`,
          `${STATUS_UZ[d.status] ?? d.status}`,
          `⏰ Muddati o'tgan: ${som(d.overdue)} (${d.overdueCount} ta to'lov)`,
          `💰 Qolgan qarz: ${som(d.debt)}`,
        ].join("\n"),
        { reply_markup: kb },
      );
    }
  });

  bot.callbackQuery(/^m:cmd:(LOCK|UNLOCK|SEND_REMINDER):([\w-]{1,64})$/, async (ctx) => {
    await ctx.answerCallbackQuery().catch(() => undefined);
    const command = ctx.match[1] as MdmCommand;
    if (command === "LOCK") {
      // Locking a customer's phone is serious: one more tap to confirm.
      return void (await ctx.reply("Telefonni bloklaysizmi? Mijoz to'lov qilmaguncha telefondan foydalana olmaydi.", {
        reply_markup: new InlineKeyboard().text("🔒 Ha, bloklash", `m:lockok:${ctx.match[2]}`).text("Bekor qilish", "home"),
      }));
    }
    await runCommand(ctx, ctx.match[2], command);
  });

  bot.callbackQuery(/^m:lockok:([\w-]{1,64})$/, async (ctx) => {
    const id = await tapped(ctx);
    await runCommand(ctx, id, "LOCK");
  });

  bot.callbackQuery(/^m:pay:([\w-]{1,64})$/, async (ctx) => {
    const id = await tapped(ctx);
    await ctx.reply("Navbatdagi to'lov naqd qabul qilinganini tasdiqlaysizmi?", {
      reply_markup: new InlineKeyboard().text("✅ Ha, qabul qilindi", `m:payok:${id}`).text("Bekor qilish", "home"),
    });
  });

  bot.callbackQuery(/^m:payok:([\w-]{1,64})$/, async (ctx) => {
    const id = await tapped(ctx);
    const me = await actorFor(ctx);
    if (!me) return;
    const res = await mdmCall("pay", me.actor, { deviceId: id });
    await ctx.editMessageReplyMarkup().catch(() => undefined);
    const text = !res
      ? UNAVAILABLE
      : res.ok
        ? `✅ To'lov qayd etildi: ${som(res.amount ?? 0)}`
        : res.error === "NOTHING_DUE"
          ? "To'lanmagan to'lov qolmagan."
          : "To'lovni qayd etib bo'lmadi (qurilma topilmadi yoki to'lov tizimi orqali to'langan).";
    await ctx.reply(text, { reply_markup: BACK_TO_MENU });
  });

  bot.callbackQuery("m:stats", async (ctx) => {
    await tapped(ctx);
    const me = await actorFor(ctx);
    if (!me) return;
    const res = await mdmCall("stats", me.actor, {});
    if (!res) return void (await ctx.reply(UNAVAILABLE));
    const lines = res.admin
      ? [
          "📊 NasiyaGuard tizimi",
          `🏪 Do'konlar: ${res.admin.verifiedStores} tasdiqlangan / ${res.admin.totalStores}`,
          `📱 Qurilmalar: ${res.admin.totalDevices} (🔒 ${res.admin.lockedDevices} bloklangan)`,
          `🕓 Tasdiq kutayotgan do'konlar: ${res.admin.pendingStores.length}`,
        ]
      : res.store
        ? [
            "📊 Nasiya statistikasi",
            `📱 Qurilmalar: ${res.store.devices}`,
            `🟢 Faol: ${res.store.active}  🟡 Ogohlantirilgan: ${res.store.warning}  🔒 Bloklangan: ${res.store.locked}`,
            `💰 Umumiy qolgan qarz: ${som(res.store.outstanding)}`,
          ]
        : ["Ma'lumot yo'q."];
    await screen(ctx, lines.join("\n"));
  });

  bot.callbackQuery("m:stores", async (ctx) => {
    await tapped(ctx);
    const chatId = chatIdOf(ctx);
    if (!chatId) return;
    const res = await mdmCall("stats", chatId, {});
    if (!res?.admin) return void (await ctx.reply(res ? "⛔ Faqat super admin uchun." : UNAVAILABLE, { reply_markup: BACK_TO_MENU }));
    if (res.admin.pendingStores.length === 0) return void (await screen(ctx, "✅ Tasdiq kutayotgan nasiya do'koni yo'q."));
    for (const s of res.admin.pendingStores) {
      await ctx.reply(`🏪 ${s.name} (${s.city})\n👤 ${s.ownerName} · 📞 ${s.phone}`, {
        reply_markup: new InlineKeyboard().text("✅ Tasdiqlash", `m:ver:${s.id}`),
      });
    }
  });

  bot.callbackQuery(/^m:ver:([\w-]{1,64})$/, async (ctx) => {
    const id = await tapped(ctx);
    const chatId = chatIdOf(ctx);
    if (!chatId) return;
    const res = await mdmCall("verify", chatId, { storeId: id });
    await ctx.editMessageReplyMarkup().catch(() => undefined);
    await ctx.reply(!res ? UNAVAILABLE : res.ok ? `✅ "${res.name}" tasdiqlandi.` : "Do'kon topilmadi yoki ruxsat yo'q.");
  });
}

async function runCommand(ctx: Context, deviceId: string, command: MdmCommand) {
  const me = await actorFor(ctx);
  if (!me) return;
  const res = await mdmCall("command", me.actor, { deviceId, command });
  await ctx.editMessageReplyMarkup().catch(() => undefined);
  await ctx.reply(!res ? UNAVAILABLE : res.ok ? COMMAND_DONE[command] : "Qurilma topilmadi yoki ruxsat yo'q.", { reply_markup: BACK_TO_MENU });
}
