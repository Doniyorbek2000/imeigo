import test from "node:test";
import assert from "node:assert/strict";
import { registerOwnerAccount } from "../src/lib/owner";
import {
  chatIdsForUser,
  createUserLinkToken,
  findChatIdentity,
  linkUserChat,
  unlinkChat,
} from "../src/lib/telegram/accounts";
import { clearPending, setPending, takePending } from "../src/lib/telegram/bot-kit";
import { latinToCyrillic } from "../src/lib/uz-cyrillic";

const randomChat = () => String(Math.floor(Math.random() * 1e12));
const randomPhone12 = () => `99891${String(Math.floor(Math.random() * 10_000_000)).padStart(7, "0")}`;

async function newOwner(): Promise<string> {
  const { data } = await registerOwnerAccount({ phone12: randomPhone12(), name: "Bot Egasi", password: "secret123" });
  assert.ok(data.user);
  return data.user.id;
}

test("a one-time token links a chat to the account; relinking moves the chat; unlink clears it", async () => {
  const [first, second] = [await newOwner(), await newOwner()];
  const chatId = randomChat();

  const token = await createUserLinkToken(first);
  const who = await linkUserChat(token, chatId);
  assert.equal(who?.userId, first);
  assert.equal(who?.role, "USER");
  assert.equal((await findChatIdentity(chatId))?.userId, first);
  assert.deepEqual(await chatIdsForUser(first), [chatId]);
  assert.equal(await linkUserChat(token, chatId), null, "token is burnt after use");
  assert.equal(await linkUserChat("x", chatId), null, "malformed token rejected");

  await linkUserChat(await createUserLinkToken(second), chatId);
  assert.equal((await findChatIdentity(chatId))?.userId, second, "one chat acts as one account");
  assert.deepEqual(await chatIdsForUser(first), [], "the previous account loses the chat");

  await unlinkChat(chatId);
  assert.equal(await findChatIdentity(chatId), null);
});

test("pending bot questions are per chat and can be cleared", () => {
  const chatId = randomChat();
  assert.equal(takePending(chatId), null);
  setPending(chatId, { kind: "partner-add", step: "imei" });
  assert.deepEqual(takePending(chatId), { kind: "partner-add", step: "imei" });
  clearPending(chatId);
  assert.equal(takePending(chatId), null);
});

test("Cyrillic app strings keep the brand name", () => {
  assert.equal(latinToCyrillic("IMEGO botiga xush kelibsiz"), "IMEGO ботига хуш келибсиз");
});

test("link tokens expire after the TTL; old tokens without a time suffix are refused", async () => {
  const { newLinkToken, isLinkTokenFresh, LINK_TOKEN_TTL_MS } = await import("../src/lib/link-token");
  const now = Date.now();
  const token = newLinkToken(now);
  assert.ok(isLinkTokenFresh(token, now + 1000));
  assert.equal(isLinkTokenFresh(token, now + LINK_TOKEN_TTL_MS + 1), false);
  assert.equal(isLinkTokenFresh("AAAAAAAAAAAAAAAAAAAAAA", now), false);
});

test("status card escapes store-entered Markdown", async () => {
  const { formatTelegramStatusCard } = await import("../src/lib/telegram-bot");
  const card = formatTelegramStatusCard({
    valid: true,
    luhn: { normalized: "356938035643809", tac: "35693803" },
    device: { tac: "35693803", brand: "Apple", model: "iPhone" },
    verdict: "INSTALLMENT",
    activeRecord: { storeName: "A_B", contractNumber: "AB_12", reportedDate: "2026-12-01T00:00:00Z", description: "5% *x [l](https://e)" },
  } as never);
  assert.ok(card.includes("A\\_B") && card.includes("AB\\_12") && card.includes("\\*x \\[l](https://e)"));
});
