import { InlineKeyboard, type Bot, type Context } from "grammy";
import { getPaymentsReport, type PeriodTotals } from "../payments-report";
import { getWallet, TOPUP_MAX, TOPUP_MIN, walletOwner } from "../wallet";
import { isTopupAmount, topupProviders, topupUrl, type TopupProvider } from "../wallet-checkout";
import { BACK_TO_MENU, chatIdOf, clearPending, LIST_LIMIT, requireRole, setPending, som, tapped } from "./bot-kit";

/** Wallet in the bot: balance and history, payment links for Payme / Click; admins get the income summary. */

const PRESETS = [20_000, 50_000, 100_000];
const PROVIDER_LABEL: Record<TopupProvider, string> = { payme: "Payme", click: "Click" };
const KIND_UZ = { TOPUP: "To'ldirildi", CHARGE: "Yechildi", REFUND: "Qaytarildi", BONUS: "Aksiya bonusi" } as const;
const STATUS_UZ = { PAID: "✅", PENDING: "🕓", CANCELLED: "✖️", REFUNDED: "↩️" } as const;

export function walletMenuRows(kb: InlineKeyboard): InlineKeyboard {
  return kb.text("💳 Hamyon", "w:show").row();
}

export function adminPaymentsMenuRows(kb: InlineKeyboard): InlineKeyboard {
  return kb.text("💰 To'lovlar", "a:pay").row();
}

function liveProviders(): TopupProvider[] {
  const p = topupProviders();
  return (["payme", "click"] as const).filter((x) => p[x]);
}

/** URL buttons that open the provider's payment page for each amount. */
function payKeyboard(userId: string, amounts: number[]): InlineKeyboard {
  const kb = new InlineKeyboard();
  for (const provider of liveProviders()) {
    for (const amount of amounts) {
      const url = topupUrl(provider, userId, amount);
      if (url) kb.url(`${PROVIDER_LABEL[provider]} · ${som(amount)}`, url);
    }
    kb.row();
  }
  return kb;
}

async function sendWallet(ctx: Context): Promise<void> {
  const who = await requireRole(ctx, ["USER", "PARTNER"]);
  if (!who) return;
  const [w, owner] = await Promise.all([getWallet(who.userId, who.role === "PARTNER" ? "PARTNER" : "USER"), walletOwner(who.userId)]);
  const lines = [
    `💳 Hamyon: ${som(w.balance)}`,
    w.price > 0 ? `Har bir yangi yozuv: ${som(w.price)} (≈ ${Math.floor(w.balance / w.price)} ta yozuvga yetadi)` : "Hozircha yozuvlar bepul.",
    "",
    w.history.length
      ? `Oxirgi amaliyotlar:\n${w.history
          .slice(0, 5)
          .map((h) => `${h.amount > 0 ? "➕" : "➖"} ${som(Math.abs(h.amount))} · ${KIND_UZ[h.kind]} · ${h.createdAt.slice(0, 16).replace("T", " ")}`)
          .join("\n")}`
      : "Hali amaliyot yo'q.",
  ];
  const providers = liveProviders();
  const { applePay, adminTelegram } = topupProviders();
  const kb = providers.length ? payKeyboard(who.userId, PRESETS).text("✍️ Boshqa summa", "w:amt").row() : new InlineKeyboard();
  if (providers.length) lines.push("", "To'lash uchun tugmani bosing: Payme yoki Click sahifasi ochiladi. Pul tushishi bilan shu yerga xabar keladi.");
  if (applePay) lines.push("🍏 Click sahifasida Apple Pay ham bor.");
  lines.push(
    "",
    `👤 Admin orqali (naqd yoki karta o'tkazmasi): @${adminTelegram} ga yozing va telefon raqamingizni yuboring${owner?.phone ? ` (${owner.phone})` : ""}.`,
  );
  await ctx.reply(lines.join("\n"), { reply_markup: kb.url(`👤 Admin orqali · @${adminTelegram}`, `https://t.me/${adminTelegram}`).row().text("⬅️ Menyu", "menu") });
}

function totalsLine(title: string, t: PeriodTotals): string {
  return `${title}: ${som(t.payme + t.click)} (${t.count} ta) · Payme ${som(t.payme)} · Click ${som(t.click)}${t.admin ? ` · admin ${som(t.admin)}` : ""}`;
}

export function registerWalletHandlers(bot: Bot): void {
  bot.command("hamyon", (ctx) => sendWallet(ctx));
  bot.callbackQuery("w:show", async (ctx) => {
    await tapped(ctx);
    await sendWallet(ctx);
  });

  bot.callbackQuery("w:amt", async (ctx) => {
    await tapped(ctx);
    const chatId = chatIdOf(ctx);
    if (!chatId || !(await requireRole(ctx, ["USER", "PARTNER"]))) return;
    setPending(chatId, { kind: "wallet-amount" });
    await ctx.reply(`Qancha so'm to'ldirasiz? Faqat raqam, ${som(TOPUP_MIN)} dan ${som(TOPUP_MAX)} gacha.\n(Bekor qilish: /menu)`, { reply_markup: BACK_TO_MENU });
  });

  bot.callbackQuery("a:pay", async (ctx) => {
    await tapped(ctx);
    if (!(await requireRole(ctx, ["ADMIN"]))) return;
    const r = await getPaymentsReport();
    const p = r.providers;
    const recent = r.rows.slice(0, LIST_LIMIT).map((x) => `${STATUS_UZ[x.status]} ${som(x.amount)} · ${PROVIDER_LABEL[x.provider]} · ${x.userName ?? "o'chirilgan hisob"} · ${x.createdAt.slice(5, 16).replace("T", " ")}`);
    await ctx.reply(
      [
        "💰 To'lovlar",
        `Payme: ${p.payme ? (p.paymeTest ? "sinov rejimi" : "ulangan ✅") : "sozlanmagan"} · Click: ${p.click ? "ulangan ✅" : "shartnoma kutilmoqda"}${p.applePay ? " · Apple Pay ✅" : ""}`,
        "",
        totalsLine("Bugun", r.today),
        totalsLine("7 kun", r.week),
        totalsLine("30 kun", r.month),
        "",
        recent.length ? `Oxirgi to'lovlar:\n${recent.join("\n")}` : "Oxirgi 30 kunda to'lov yo'q.",
      ].join("\n"),
      { reply_markup: BACK_TO_MENU },
    );
  });
}

/** Reply to "✍️ Boshqa summa": payment links for exactly that amount. */
export async function handleWalletAmountInput(ctx: Context, chatId: string, text: string): Promise<void> {
  clearPending(chatId);
  const who = await requireRole(ctx, ["USER", "PARTNER"]);
  if (!who) return;
  const amount = Number(text.replace(/[\s,.]/g, ""));
  if (!isTopupAmount(amount)) {
    setPending(chatId, { kind: "wallet-amount" });
    return void (await ctx.reply(`❌ Summa ${som(TOPUP_MIN)} dan ${som(TOPUP_MAX)} gacha butun son bo'lsin. Qayta yozing:`, { reply_markup: BACK_TO_MENU }));
  }
  if (!liveProviders().length) return void (await ctx.reply("Onlayn to'lov hali ishga tushmagan.", { reply_markup: BACK_TO_MENU }));
  await ctx.reply(`💳 ${som(amount)} — to'lov usulini tanlang:`, { reply_markup: payKeyboard(who.userId, [amount]).text("⬅️ Menyu", "menu") });
}
