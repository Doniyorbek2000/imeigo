import test, { before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { Bot } from "grammy";
import { registerOwnerAccount } from "../src/lib/owner";
import { SAMPLE_CLEAN_TEST_IMEIS, SEED_IMEI_RECORDS } from "../src/lib/seed-data";
import { createUserLinkToken, linkUserChat } from "../src/lib/telegram/accounts";
import { formatStatusCard, readImeisFromPhoto } from "../src/lib/telegram/bot-check";
import { MENU_TITLE, when } from "../src/lib/telegram/bot-kit";

type Button = { text: string; callback_data?: string; url?: string };
type Call = { method: string; payload: { text?: string; reply_markup?: { inline_keyboard: Button[][] } } };

let bot: Bot;
let calls: Call[] = [];
let updateId = 1;

/** The real bot with Telegram's side replaced: every API call is recorded instead of sent. */
before(async () => {
  process.env.TELEGRAM_BOT_TOKEN = "1:test";
  const { getTelegramBot } = await import("../src/lib/telegram-bot");
  bot = getTelegramBot() as Bot;
  bot.botInfo = { id: 1, is_bot: true, first_name: "IMEGO", username: "imego_uzbot" } as never;
  bot.api.config.use(async (_prev, method, payload) => {
    calls.push({ method, payload: payload as Call["payload"] });
    return { ok: true, result: true } as never;
  });
});

const newChat = () => Math.floor(Math.random() * 1e9) + 1;
const buttonsOf = (c: Call) => c.payload.reply_markup?.inline_keyboard.flat() ?? [];
const shown = () => calls.filter((c) => c.method === "sendMessage" || c.method === "editMessageText");

async function send(chatId: number, text: string, type: "private" | "group" = "private"): Promise<Call[]> {
  calls = [];
  const entities = text.startsWith("/") ? [{ type: "bot_command", offset: 0, length: text.split(" ")[0].length }] : undefined;
  await bot.handleUpdate({
    update_id: updateId++,
    message: { message_id: 1, date: 1, chat: { id: chatId, type, first_name: "A", title: "G" }, from: { id: chatId, is_bot: false, first_name: "A" }, text, entities },
  } as never);
  return shown();
}

async function tap(chatId: number, data: string, on: Call["payload"]): Promise<Call[]> {
  calls = [];
  await bot.handleUpdate({
    update_id: updateId++,
    callback_query: {
      id: "1",
      chat_instance: "1",
      data,
      from: { id: chatId, is_bot: false, first_name: "A" },
      message: { message_id: 1, date: 1, chat: { id: chatId, type: "private", first_name: "A" }, ...on },
    },
  } as never);
  return shown();
}

test("/start and /menu show one and the same menu, without the old buyer checklist", async () => {
  const chat = newChat();
  const [start] = await send(chat, "/start");
  const [menu] = await send(chat, "/menu");
  assert.deepEqual(start, menu);
  assert.ok(start.payload.text?.startsWith(MENU_TITLE));
  assert.equal(buttonsOf(start)[0].callback_data, "action_check");
  assert.ok(!buttonsOf(start).some((b) => /checklist|guide_/.test(b.callback_data ?? "")));
});

test("a tap inside the menu edits it; a tap on a result keeps the result and sends a new message", async () => {
  const chat = newChat();
  const [menu] = await send(chat, "/menu");
  const [ask] = await tap(chat, "action_check", menu.payload);
  assert.equal(ask.method, "editMessageText");
  assert.equal((await tap(chat, "home", ask.payload))[0].method, "editMessageText");

  const [card] = await send(chat, SEED_IMEI_RECORDS[4].imei);
  assert.equal((await tap(chat, "menu", card.payload))[0].method, "sendMessage");
  assert.equal((await tap(chat, "action_check", card.payload))[0].method, "sendMessage");
});

test("every button of the menu and of a result is answered", async () => {
  const chat = newChat();
  const [menu] = await send(chat, "/menu");
  const [card] = await send(chat, SEED_IMEI_RECORDS[0].imei);
  for (const from of [menu, card]) {
    for (const b of buttonsOf(from).filter((x) => x.callback_data)) {
      const replies = await tap(chat, b.callback_data as string, from.payload);
      assert.equal(replies.length, 1, `${b.text} shows one screen`);
      assert.doesNotMatch(replies[0].payload.text ?? "", /Xatolik/);
    }
  }
});

test("a button from an older version stops its spinner", async () => {
  await tap(newChat(), "action_checklist", { text: "old" });
  assert.deepEqual(calls.map((c) => c.method), ["answerCallbackQuery"]);
});

test("an IMEI inside any text is found; two IMEIs give one card with the worst verdict", async () => {
  const chat = newChat();
  const [clean, stolen] = [SAMPLE_CLEAN_TEST_IMEIS[0], SEED_IMEI_RECORDS[4].imei];
  const [spaced] = await send(chat, `IMEI: ${clean.slice(0, 6)} ${clean.slice(6, 12)} ${clean.slice(12)}`);
  assert.match(spaced.payload.text ?? "", new RegExp(clean));

  const both = await send(chat, `IMEI1: ${clean}\nIMEI2: ${stolen}`);
  assert.equal(both.length, 1);
  const text = both[0].payload.text ?? "";
  assert.ok(text.startsWith("🔴") && text.includes(clean) && text.includes(stolen));
  assert.ok(buttonsOf(both[0]).some((b) => b.url?.endsWith("/found")));
});

test("wrong input says what is wrong", async () => {
  const chat = newChat();
  const reply = async (text: string) => (await send(chat, text))[0].payload.text ?? "";
  assert.match(await reply("salom"), /15 ta raqamni yozing/);
  assert.match(await reply("12345678901234"), /siz 14 ta/);
  assert.match(await reply("123456789012345"), /nazorat raqami/);
  assert.match(await reply("F2LXK1B8JC6D"), /seriya raqami bo'yicha yozuv yo'q/);
});

test("groups: chatter is ignored, a real IMEI is answered without account buttons", async () => {
  const chat = newChat();
  assert.equal((await send(chat, "salom hammaga", "group")).length, 0);
  assert.equal((await send(chat, "123456789012345", "group")).length, 0);
  const [card] = await send(chat, SAMPLE_CLEAN_TEST_IMEIS[0], "group");
  assert.ok(buttonsOf(card).every((b) => b.url));
});

test("checks per minute are limited per person", async () => {
  const chat = newChat();
  for (let i = 0; i < 30; i++) await send(chat, SAMPLE_CLEAN_TEST_IMEIS[0]);
  assert.match((await send(chat, SAMPLE_CLEAN_TEST_IMEIS[0]))[0].payload.text ?? "", /Juda ko'p/);
});

test("a phone owner sees their own sections and every one opens", async () => {
  const chat = newChat();
  const phone12 = `99891${String(Math.floor(Math.random() * 1e7)).padStart(7, "0")}`;
  const { data } = await registerOwnerAccount({ phone12, name: "Bot Egasi", password: "secret123" });
  await linkUserChat(await createUserLinkToken(data.user?.id ?? ""), String(chat));
  const [menu] = await send(chat, "/menu");
  assert.match(menu.payload.text ?? "", /Bot Egasi · Foydalanuvchi/);
  for (const b of buttonsOf(menu).filter((x) => x.callback_data)) {
    const [reply] = await tap(chat, b.callback_data as string, menu.payload);
    assert.equal(reply?.method, "editMessageText", b.text);
  }
});

test("the card escapes what a store typed", () => {
  const card = formatStatusCard({
    valid: true,
    luhn: { normalized: "356938035643809", tac: "35693803" },
    device: { tac: "35693803", brand: "Apple", model: "iPhone", recognized: true },
    verdict: "INSTALLMENT",
    paidOffHistoryCount: 0,
    checkedAt: "2026-12-21T19:30:00Z",
    activeRecord: { status: "INSTALLMENT", storeName: "A&B <b>", contractNumber: "AB_12", reportedDate: "2026-12-01T00:00:00Z", description: '<a href="https://e">x</a>' },
  } as never);
  assert.ok(card.includes("A&amp;B &lt;b&gt;") && card.includes("AB_12") && !card.includes("<a "));
});

test("times are shown in Tashkent, not in UTC", () => {
  assert.equal(when("2026-12-21T19:30:00Z"), "22.12.2026, 00:30");
  assert.equal(when("2026-12-21T19:30:00Z", false), "22.12.2026");
});

test("both barcodes of a box label are read from a photo; a picture without one gives nothing", async () => {
  const label = readFileSync(new URL("./fixtures/box-label.png", import.meta.url));
  assert.deepEqual((await readImeisFromPhoto(label)).sort(), ["862244065102759", "862244065102767"]);
  assert.deepEqual(await readImeisFromPhoto(readFileSync(new URL("./fixtures/no-barcode.png", import.meta.url))), []);
});
