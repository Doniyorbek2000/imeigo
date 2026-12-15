import { Bot, InlineKeyboard } from "grammy";
import { lookupImei, ImeiLookupResponse } from "./imei-service";
import { linkTelegramChat } from "./partner-alerts";
import { deviceName } from "./tac-db";
import { registerAdminHandlers } from "./telegram/bot-admin";
import { chatIdOf, clearPending } from "./telegram/bot-kit";
import { registerAdminExtraHandlers } from "./telegram/bot-admin-extra";
import { registerLostHandlers } from "./telegram/bot-lost";
import { handleLinkPayload, handlePendingInput, registerMenuHandlers } from "./telegram/bot-menu";
import { registerMdmHandlers } from "./telegram/bot-mdm";
import { registerOwnerHandlers } from "./telegram/bot-owner";
import { registerPartnerHandlers } from "./telegram/bot-partner";
import { registerWalletHandlers } from "./telegram/bot-wallet";

let cachedBot: Bot | null = null;
let cachedToken: string | null = null;

/** Escapes legacy-Markdown markers so store-entered text can neither break the message (400) nor inject links. */
function md(text: string | null | undefined): string {
  return (text ?? "").replace(/([_*`\[])/g, "\\$1");
}

export function formatTelegramStatusCard(res: ImeiLookupResponse): string {
  if (!res.valid) {
    return [
      "❌ *Noto'g'ri IMEI formati / Неверный IMEI*",
      "",
      `Kiritilgan raqam: \`${res.luhn.normalized || res.luhn.raw}\``,
      "15 xonali haqiqiy IMEI raqamini yuboring (Luhn nazorat raqami mos kelmadi).",
      "_Отправьте корректный 15-значный IMEI._",
    ].join("\n");
  }

  const specs = [
    `📱 *Qurilma / Устройство:* ${md(deviceName(res.device)) || "aniqlanmadi / не определено"}`,
    `🔢 *IMEI:* \`${res.luhn.normalized}\` (TAC: \`${res.device.tac}\`)`,
  ];

  let header = "";
  let details = "";

  if (res.verdict === "NOT_FOUND") {
    header = "⚪ *IMEGO BAZASIDA TOPILMADI*\n_Нет в базе IMEGO_";
    details =
      "Bu telefonni na do'kon, na egasi IMEGO'da ro'yxatdan o'tkazgan: u haqida ma'lumot yo'q. Bu xavfsiz degani emas, sotuvchidan quti va hujjatlarni so'rang.";
  } else if (res.verdict === "CLEAN") {
    header = "🟢 *BAZADA SALBIY QAYD TOPILMADI*\n_Негативных записей в базе не найдено_";
    details =
      "Tasdiqlangan nasiya do'konlari bazasida faol nasiya, o'g'irlik yoki MDM blok qayd etilmagan.";
  } else if (res.verdict === "PAID_OFF") {
    header = "🔵 *KREDIT YOPILGAN*\n_Рассрочка полностью погашена_";
    details =
      "Do'kon nasiya to'liq to'langanini tasdiqlagan. Bu boshqa xavflar yo'qligini kafolatlamaydi: tekshiruv ro'yxatini bajaring.";
  } else if (res.verdict === "INSTALLMENT" || res.verdict === "OVERDUE") {
    header =
      res.verdict === "OVERDUE"
        ? "🟠 *KREDIT MUDDATI O'TGAN*\n_Просрочка по рассрочке: магазин заблокировал устройство_"
        : "🟡 *NASIYA / KREDIT QAYDI MAVJUD*\n_Обнаружена запись о рассрочке_";
    details = [
      `🏪 *Do'kon / Источник:* ${md(res.activeRecord?.storeName) || "Hamkor do'kon"}`,
      res.activeRecord?.contractNumber
        ? `📄 *Shartnoma №:* ${md(res.activeRecord.contractNumber)}`
        : null,
      `📅 *Sana:* ${res.activeRecord?.reportedDate.slice(0, 10) ?? "-"}`,
      res.activeRecord?.description ? `📝 *Izoh:* ${md(res.activeRecord.description)}` : null,
    ]
      .filter(Boolean)
      .join("\n");
  } else {
    header = "🔴 *XAVFLI: O'G'IRLANGAN / YO'QOLGAN*\n_ОПАСНО: кража или потеря_";
    details = [
      `⚠️ *Holat:* ${md(res.activeRecord?.status)}`,
      `📍 *Manba:* ${md(res.activeRecord?.storeName) || "Tasdiqlangan ariza"}`,
      `📅 *Sana:* ${res.activeRecord?.reportedDate.slice(0, 10) ?? "-"}`,
      res.activeRecord?.description ? `📝 *Izoh:* ${md(res.activeRecord.description)}` : null,
    ]
      .filter(Boolean)
      .join("\n");
  }

  const disclaimer =
    "⚠️ _Eslatma: natija faqat admin tasdiqlagan nasiya do'konlari kiritgan ma'lumotlarga asoslangan. Xariddan oldin quyidagi tugmalar orqali iPhone/Samsung/Xiaomi tekshiruvini ham bajaring._";

  return [header, "", ...specs, "", details, "", disclaimer].join("\n");
}

export function getAntiFraudChecklistText(): string {
  return [
    "🛡️ *Xaridor uchun 5 qadamli tekshiruv (Anti-Fraud Checklist):*",
    "",
    "1️⃣ *iCloud / Google / Mi Account:* Sotuvchi hisobdan chiqqaniga va telefonni zavod holatiga (Reset) qaytarganiga ishonch hosil qiling.",
    "2️⃣ *MDM / Nasiya nazorati:* iPhone → Settings → General → VPN & Device Management; Samsung → Knox Guard / PayJoy yo'qligini tekshiring.",
    "3️⃣ *IMEI mosligi:* `*#06#` dagi raqam quti va SIM-loto bilan bir xil bo'lsin.",
    "4️⃣ *UzIMEI:* `uzimei.uz` da ro'yxatdan o'tganini tekshiring.",
    "5️⃣ *Chek va hujjat:* Asl xarid cheki va sotuvchi pasport/ID sini so'rang.",
  ].join("\n");
}

export function getBrandInspectionGuide(
  brand: "IPHONE" | "SAMSUNG" | "XIAOMI"
): string {
  if (brand === "IPHONE") {
    return [
      "🍎 *iPhone sotib olishdan oldin MDM & Kredit tekshiruvi:*",
      "",
      "1. *MDM Profil:* `Settings → General → VPN & Device Management` ga kiring. Agar u yerda biror do'kon yoki kompaniya profili bo'lsa — telefon *nasiyada yoki korporativ blokda*!",
      "2. *iCloud (Find My):* `Settings → [Ism]` bo'limi bo'sh bo'lishi va *Erase All Content and Settings* qilinganda parol so'ramasligi shart.",
      "3. *SIM Lock:* `Settings → General → About → Carrier Lock` da *No SIM restrictions* yozilgan bo'lishi kerak.",
      "4. *IMEI solishtirish:* `*#06#` terib chiqqan IMEI ni quti va SIM-loto bilan solishtiring.",
    ].join("\n");
  }

  if (brand === "SAMSUNG") {
    return [
      "📱 *Samsung (Knox Guard / Nasiya) tekshiruvi:*",
      "",
      "1. *Knox Guard (KG State):* Telefonni o'chirib, Volume Up + Volume Down bosib USB orqali *Download Mode* ga kiring: `KG STATE` qatorida *Prenormal* yoki *Locked* bo'lsa — telefon *nasiyada*!",
      "2. *Nasiya ilovalari:* Sozlamalar → Ilovalar bo'limida *PayJoy*, *Device Services* yoki do'kon nazorat ilovalari yo'qligini tekshiring.",
      "3. *Factory Reset:* Sozlamalar → Reset → *Factory data reset* tugmasi kulrang (o'chirilgan) bo'lsa, telefonda MDM blok bor.",
    ].join("\n");
  }

  return [
    "🟠 *Xiaomi / Redmi / POCO / Honor tekshiruvi:*",
    "",
    "1. *Mi Account:* `Settings → Mi Account` bo'limida begona hisob yo'qligiga ishonch hosil qiling (`Find device` o'chirilgan bo'lsin).",
    "2. *Nasiya / Device Admin:* `Settings → Passwords & security → Privacy → Device admin apps` da begona ilova yo'qligini tekshiring.",
    "3. *Bootloader & Reset:* Telefonni o'z qo'lingiz bilan Reset qilib, internetga ulab ko'ring — agar blok chiqmasa toza.",
  ].join("\n");
}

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

  // Only verified installment stores add records (via /partner); bot users can only check.
  const mainKeyboard = new InlineKeyboard()
    .text("🔍 IMEI Tekshirish", "action_check")
    .url("🏪 Nasiya do'konlari uchun", `${baseUrl}/partner`)
    .row()
    .text("🍎 iPhone MDM", "guide_iphone")
    .text("📱 Samsung Knox", "guide_samsung")
    .text("🟠 Xiaomi / Honor", "guide_xiaomi")
    .row()
    .text("ℹ️ *#06# Qo'llanma", "action_howto")
    .text("🛡️ 5 Qadam Checklist", "action_checklist")
    .row()
    .text("📋 Mening menyum (hisob)", "menu");

  bot.command("start", async (ctx) => {
    // Deep link from /partner: t.me/<bot>?start=link_<token> binds this chat for check alerts.
    const payload = typeof ctx.match === "string" ? ctx.match.trim() : "";
    if (payload.startsWith("link_") && ctx.chat) {
      const storeName = await linkTelegramChat(payload.slice(5), String(ctx.chat.id));
      await ctx.reply(
        storeName
          ? `✅ "${storeName}" do'koni ulandi. Nasiyadagi telefoningiz IMEI'si tekshirilganda shu yerga xabar keladi.`
          : "❌ Havola eskirgan yoki noto'g'ri. Kabinetdan yangi havola oling."
      );
      return;
    }
    // u_<token> (web account) and m_<token> (installment panel) bind this chat for management.
    if (await handleLinkPayload(ctx, payload, baseUrl)) return;

    const welcome = [
      "🇺🇿 *IMEGO* botiga xush kelibsiz!",
      "🇷🇺 Добро пожаловать в бот *IMEGO*!",
      "",
      "Telefon sotib olishdan oldin *15 xonali IMEI* raqamini yuboring — biz uni hamkor do'konlar nasiya/kredit va o'g'irlangan qurilmalar bazasidan tekshirib beramiz.",
      "",
      "Pastdagi tugmalar orqali iPhone, Samsung va Xiaomi telefonlarini *o'zingiz tekshirish* qo'llanmasini ham olishingiz mumkin 👇",
    ].join("\n");

    await ctx.reply(welcome, {
      parse_mode: "Markdown",
      reply_markup: mainKeyboard,
    });
  });

  bot.callbackQuery("action_check", async (ctx) => {
    await ctx.answerCallbackQuery();
    await ctx.reply(
      "📲 15 xonali IMEI raqamini chatga yuboring.\nMasalan: `*#06#` terib ekrandagi raqamni kiriting.",
      { parse_mode: "Markdown" }
    );
  });

  bot.callbackQuery("action_howto", async (ctx) => {
    await ctx.answerCallbackQuery();
    await ctx.reply(
      [
        "ℹ️ *IMEI ni qanday topish mumkin?*",
        "1. Telefonda `*#06#` tering.",
        "2. iPhone: Settings → General → About.",
        "3. Android: Sozlamalar → Telefon haqida.",
        "4. So'ng 15 ta raqamni shu yerga yuboring!",
      ].join("\n"),
      { parse_mode: "Markdown" }
    );
  });

  bot.callbackQuery("action_checklist", async (ctx) => {
    await ctx.answerCallbackQuery();
    await ctx.reply(getAntiFraudChecklistText(), { parse_mode: "Markdown" });
  });

  bot.callbackQuery("guide_iphone", async (ctx) => {
    await ctx.answerCallbackQuery();
    await ctx.reply(getBrandInspectionGuide("IPHONE"), { parse_mode: "Markdown" });
  });

  bot.callbackQuery("guide_samsung", async (ctx) => {
    await ctx.answerCallbackQuery();
    await ctx.reply(getBrandInspectionGuide("SAMSUNG"), { parse_mode: "Markdown" });
  });

  bot.callbackQuery("guide_xiaomi", async (ctx) => {
    await ctx.answerCallbackQuery();
    await ctx.reply(getBrandInspectionGuide("XIAOMI"), { parse_mode: "Markdown" });
  });

  registerMenuHandlers(bot, baseUrl);
  registerAdminHandlers(bot);
  registerAdminExtraHandlers(bot);
  registerLostHandlers(bot);
  registerPartnerHandlers(bot);
  registerOwnerHandlers(bot);
  registerMdmHandlers(bot);
  registerWalletHandlers(bot);

  bot.on("message:text", async (ctx) => {
    const text = ctx.message.text.trim();
    if (await handlePendingInput(ctx, text)) return;
    const digits = text.replace(/\D/g, "");

    if (digits.length < 8) {
      await ctx.reply(
        "Iltimos, tekshirish uchun 15 xonali IMEI raqamini yuboring (yoki /start ni bosing).",
        { reply_markup: mainKeyboard }
      );
      return;
    }

    const telegramUser = ctx.from?.username
      ? `@${ctx.from.username}`
      : String(ctx.from?.id ?? "unknown");

    const lookup = await lookupImei(digits, {
      channel: "TELEGRAM",
      telegramUser,
    });

    const cardKeyboard = new InlineKeyboard()
      .text("🛡️ 5 Qadam Checklist", "action_checklist")
      .text(
        lookup.device.brand === "Apple"
          ? "🍎 iPhone MDM"
          : lookup.device.brand === "Samsung"
            ? "📱 Samsung Knox"
            : "🟠 Android Tekshiruv",
        lookup.device.brand === "Apple"
          ? "guide_iphone"
          : lookup.device.brand === "Samsung"
            ? "guide_samsung"
            : "guide_xiaomi"
      )
      .row()
      .url("🌐 Web-da ko'rish", `${baseUrl}/?imei=${lookup.luhn.normalized}`);

    await ctx.reply(formatTelegramStatusCard(lookup), {
      parse_mode: "Markdown",
      reply_markup: cardKeyboard,
    });
  });

  // Log and swallow handler errors: the webhook still answers 200, so Telegram does not redeliver the update forever.
  bot.catch((err) => console.error("[telegram-bot]", err.error));

  cachedBot = bot;
  cachedToken = token;
  return bot;
}
