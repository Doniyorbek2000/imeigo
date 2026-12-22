import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { InlineKeyboard, type Bot, type Context } from "grammy";
import { DICTIONARIES } from "../i18n";
import { lookupImei, lookupSerial, type ImeiLookupResponse, type RiskVerdict } from "../imei-service";
import { extractImeis, extractImeisFromText } from "../imei-text";
import { allow } from "../rate-limit";
import { deviceName } from "../device-name";
import { chatIdOf, downloadTelegramFile, ERROR_TEXT, screen, SCREEN_HOME, tapped, when } from "./bot-kit";

/** The public part of the bot: an IMEI, a serial number or a photo of the barcode in, the same verdict as the site out. */

const uz = DICTIONARIES.uz;
const r = uz.result;
const ru = DICTIONARIES.ru.result;

/** Same limit as the web check: a buyer checks a handful of phones, bulk reading of the registry is stopped. */
const CHECKS_PER_MINUTE = 30;
const MAX_IMEIS = 2;
const IMEI_LENGTH = 15;
/** Below this many digits the text is not an attempt at an IMEI. */
const MIN_IMEI_DIGITS = 8;
const PHOTO_MAX_BYTES = 5 * 1024 * 1024;

type VerdictText = { icon: string; title: string; titleRu: string; desc: string; advice: string };

const VERDICT_TEXT: Record<RiskVerdict, VerdictText> = {
  NOT_FOUND: { icon: "⚪", title: r.notFoundTitle, titleRu: ru.notFoundTitle, desc: r.notFoundDesc, advice: `${r.notFoundWarningTitle}. ${r.notFoundWarning}` },
  CLEAN: { icon: "🟢", title: r.cleanTitle, titleRu: ru.cleanTitle, desc: r.cleanDesc, advice: r.cleanAdvice },
  PAID_OFF: { icon: "🔵", title: r.paidOffTitle, titleRu: ru.paidOffTitle, desc: r.paidOffDesc, advice: r.paidOffAdvice },
  INSTALLMENT: { icon: "🟡", title: r.installmentTitle, titleRu: ru.installmentTitle, desc: r.installmentDesc, advice: r.installmentAdvice },
  OVERDUE: { icon: "🟠", title: r.overdueTitle, titleRu: ru.overdueTitle, desc: r.overdueDesc, advice: r.overdueAdvice },
  DANGER: { icon: "🔴", title: r.dangerTitle, titleRu: ru.dangerTitle, desc: r.dangerDesc, advice: r.dangerAdvice },
};

const WORST_FIRST: RiskVerdict[] = ["DANGER", "OVERDUE", "INSTALLMENT", "PAID_OFF", "CLEAN", "NOT_FOUND"];

const HOW_TO_SEND = [
  "📲 Telefonning IMEI raqamini yuboring:",
  "",
  "• 15 ta raqamni yozing",
  "• yoki quti / *#06# ekranidagi shtrix-kodni rasmga olib yuboring",
  "• yoki seriya raqamini yozing",
].join("\n");

const WHERE_IS_IMEI = [
  "ℹ️ IMEI qayerda?",
  "",
  "• Istalgan telefon: *#06# tering, raqam ekranda chiqadi",
  "• iPhone: Sozlamalar → Asosiy → Bu qurilma haqida",
  "• Android: Sozlamalar → Telefon haqida",
  "• Telefon qutisidagi yorliqda",
  "",
  "Raqamni yoki shtrix-kod rasmini shu chatga yuboring.",
].join("\n");

/** Escapes text for Telegram HTML, so what a store typed can neither break the message nor inject a link. */
function esc(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

const row = (label: string, value: string | null | undefined) => (value ? `${label}: <b>${esc(value)}</b>` : null);

/** The answer as one HTML message; `all` lists both IMEIs of a dual-SIM phone, `res` being the worst of them. */
export function formatStatusCard(res: ImeiLookupResponse, all: ImeiLookupResponse[] = [res]): string {
  const { verdict, activeRecord: record } = res;
  const text = VERDICT_TEXT[verdict];
  const name = deviceName(res.device);
  const credit =
    verdict === "OVERDUE" ? r.summaryOverdue : verdict === "INSTALLMENT" ? r.summaryActive : res.paidOffHistoryCount > 0 ? r.summaryClosed : r.summaryNone;
  const theft = verdict === "DANGER" ? (record ? uz.statusLabels[record.status] : r.summaryReported) : r.summaryNone;
  const imeis =
    all.length > 1
      ? all.map((x, i) => `IMEI ${i + 1}: <code>${x.luhn.normalized}</code> ${VERDICT_TEXT[x.verdict].icon}`)
      : [`IMEI: <code>${res.luhn.normalized}</code>`];

  const blocks = [
    [`${text.icon} <b>${esc(text.title)}</b>`, `<i>${esc(text.titleRu)}</i>`],
    [esc(text.desc)],
    [name && `📱 <b>${esc(name)}</b>`, ...imeis, row(uz.hero.modeSerial, res.matchedSerial)],
    [row(r.summaryCredit, credit), row(r.summaryTheft, theft)],
    record && [
      row(`🏪 ${r.storeName}`, record.storeName),
      row("📅 Sana", when(record.reportedDate, false)),
      row("📄 Shartnoma", record.contractNumber),
      row("📞 Bog'lanish", record.contactInfo),
      record.description && `📝 ${esc(record.description.slice(0, 500))}`,
    ],
    !record && [
      res.ownerRegistered && `👤 ${esc(r.ownerRegistered)}`,
      res.soldBy && `🏪 ${esc(r.soldByStore.replace("{store}", res.soldBy.storeName).replace("{date}", when(res.soldBy.date, false)))}`,
    ],
    [`<blockquote>💡 ${esc(text.advice)}</blockquote>`],
    [`🕒 ${when(res.checkedAt)}`],
  ];
  return blocks
    .map((lines) => (lines || []).filter(Boolean).join("\n"))
    .filter(Boolean)
    .join("\n\n");
}

function cardKeyboard(res: ImeiLookupResponse, baseUrl: string, isPrivate: boolean): InlineKeyboard {
  const url = `${baseUrl}/?imei=${res.luhn.normalized}`;
  const kb = new InlineKeyboard();
  if (res.verdict === "DANGER") kb.url("📢 Men bu telefonni topdim", `${baseUrl}/found`).row();
  // The dispute form is on the site's result page.
  kb.url(res.activeRecord ? "⚖️ Saytda ochish / e'tiroz" : "🌐 Saytda ochish", url);
  kb.url("↗️ Ulashish", `https://t.me/share/url?url=${encodeURIComponent(url)}`).row();
  return isPrivate ? kb.text("🔍 Yana tekshirish", "action_check").text("⬅️ Menyu", "menu") : kb;
}

function telegramUserOf(ctx: Context): string {
  return ctx.from?.username ? `@${ctx.from.username}` : String(ctx.from?.id ?? "unknown");
}

/** False (after telling the user) once this person has used up the minute's checks. */
async function mayCheck(ctx: Context): Promise<boolean> {
  if (allow(`tg-check:${ctx.from?.id ?? ctx.chat?.id}`, CHECKS_PER_MINUTE, 60_000)) return true;
  await ctx.reply("⏳ Juda ko'p tekshiruv. Bir daqiqadan so'ng qayta urinib ko'ring.");
  return false;
}

async function replyWithCard(ctx: Context, results: ImeiLookupResponse[], baseUrl: string): Promise<void> {
  const worst = WORST_FIRST.map((v) => results.find((x) => x.verdict === v)).find(Boolean) ?? results[0];
  await ctx.reply(formatStatusCard(worst, results), {
    parse_mode: "HTML",
    link_preview_options: { is_disabled: true },
    reply_markup: cardKeyboard(worst, baseUrl, Boolean(chatIdOf(ctx))),
  });
}

async function checkImeis(ctx: Context, imeis: string[], baseUrl: string): Promise<void> {
  if (!(await mayCheck(ctx))) return;
  await ctx.replyWithChatAction("typing").catch(() => undefined);
  const options = { channel: "TELEGRAM", telegramUser: telegramUserOf(ctx) } as const;
  await replyWithCard(ctx, await Promise.all(imeis.slice(0, MAX_IMEIS).map((imei) => lookupImei(imei, options))), baseUrl);
}

/** One word with both letters and digits, long enough to be a serial number and not a chat word. */
const SERIAL_LIKE = /^(?=.*\d)(?=.*[A-Za-z])[A-Za-z0-9-]{8,20}$/;

async function checkSerial(ctx: Context, text: string, baseUrl: string): Promise<void> {
  if (!(await mayCheck(ctx))) return;
  const found = await lookupSerial(text, { channel: "TELEGRAM", telegramUser: telegramUserOf(ctx) });
  if (found.kind === "found") return replyWithCard(ctx, [found.response], baseUrl);
  await ctx.reply("🔎 Bu seriya raqami bo'yicha yozuv yo'q. Bu xavfsiz degani emas: IMEI raqamini ham tekshiring (*#06#).");
}

/** Any text that is not an answer to an open question. Groups only get an answer to a real IMEI. */
export async function handleCheckText(ctx: Context, text: string, baseUrl: string): Promise<void> {
  const imeis = extractImeisFromText(text);
  if (imeis.length) return checkImeis(ctx, imeis, baseUrl);
  if (!chatIdOf(ctx)) return;
  if (SERIAL_LIKE.test(text)) return checkSerial(ctx, text, baseUrl);

  const count = text.replace(/\D/g, "").length;
  const reply =
    count < MIN_IMEI_DIGITS
      ? HOW_TO_SEND
      : count === IMEI_LENGTH
        ? "❌ Bu raqam IMEI emas: nazorat raqami mos kelmadi. Bitta raqam xato yozilgan bo'lishi mumkin, *#06# bilan solishtirib qayta yuboring."
        : `❌ IMEI 15 ta raqamdan iborat, siz ${count} ta yubordingiz. Tekshirib qayta yuboring.`;
  await ctx.reply(reply, { reply_markup: new InlineKeyboard().text("ℹ️ IMEI qayerda?", "action_howto").text("⬅️ Menyu", "menu") });
}

let zxing: Promise<typeof import("zxing-wasm/reader")> | null = null;

/** The web scanner's own barcode reader, with its wasm taken from /public instead of the package's CDN. */
function loadZxing() {
  zxing ??= (async () => {
    const [mod, wasm] = await Promise.all([import("zxing-wasm/reader"), readFile(join(process.cwd(), "public", "zxing_reader.wasm"))]);
    mod.prepareZXingModule({ overrides: { wasmBinary: new Uint8Array(wasm).buffer } });
    return mod;
  })().catch((err) => {
    zxing = null;
    throw err;
  });
  return zxing;
}

/** IMEIs in the barcodes of a photo (box label, *#06# screen). */
export async function readImeisFromPhoto(bytes: Uint8Array): Promise<string[]> {
  const { readBarcodes } = await loadZxing();
  const codes = await readBarcodes(bytes, { formats: ["Code128", "Code39", "EAN13", "QRCode", "DataMatrix"], tryHarder: true });
  return [...new Set(codes.flatMap((c) => extractImeis(c.text)))];
}

export function registerCheckHandlers(bot: Bot, baseUrl: string): void {
  const askImei = (ctx: Context) => screen(ctx, HOW_TO_SEND, new InlineKeyboard().text("ℹ️ IMEI qayerda?", "action_howto").row().text("⬅️ Menyu", "home"));
  bot.command("tekshirish", askImei);
  bot.callbackQuery("action_check", async (ctx) => {
    await tapped(ctx);
    await askImei(ctx);
  });
  bot.callbackQuery("action_howto", async (ctx) => {
    await tapped(ctx);
    await screen(ctx, WHERE_IS_IMEI, SCREEN_HOME);
  });

  // Photos only: Telegram re-encodes them to a bounded size, a file could unpack to gigabytes of pixels.
  bot.on("message:photo", async (ctx) => {
    if (!chatIdOf(ctx) || !(await mayCheck(ctx))) return;
    await ctx.replyWithChatAction("typing").catch(() => undefined);
    const bytes = await downloadTelegramFile(ctx, ctx.message.photo.at(-1)?.file_id ?? "", PHOTO_MAX_BYTES);
    if (!bytes) return void (await ctx.reply(ERROR_TEXT));
    const imeis = await readImeisFromPhoto(bytes);
    if (imeis.length) return checkImeis(ctx, imeis, baseUrl);
    await ctx.reply("📷 Rasmda IMEI shtrix-kodi topilmadi. Shtrix-kodni yaqindan, aniq va yorug'da oling yoki 15 ta raqamni yozib yuboring.", {
      reply_markup: new InlineKeyboard().text("ℹ️ IMEI qayerda?", "action_howto").text("⬅️ Menyu", "menu"),
    });
  });
  bot.on("message:document", async (ctx) => {
    if (chatIdOf(ctx)) await ctx.reply("📷 Shtrix-kodni fayl emas, oddiy rasm qilib yuboring yoki IMEI raqamini yozing.");
  });
}
