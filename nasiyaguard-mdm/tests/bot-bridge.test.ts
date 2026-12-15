import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { normalizeImei } from "../src/lib/imei";
import { createMdmLinkToken, findMdmIdentity, linkMdmChat, listDebtors, payNextDue, unlinkMdmChat } from "../src/lib/bot-bridge";
import { enrollDevice, withDb, writeDemoDb } from "../src/lib/store";
import { POST as botPost } from "../src/app/api/bot/route";

function randomImei(): string {
  const first14 = `35693804${String(Math.floor(Math.random() * 1_000_000)).padStart(6, "0")}`;
  for (let d = 0; d <= 9; d++) if (normalizeImei(first14 + d)) return first14 + d;
  throw new Error("unreachable");
}

const randomChat = () => String(Math.floor(Math.random() * 1e12));

test("link token binds a chat once, moves a chat between users, and unlink clears it", async () => {
  const chatId = randomChat();
  const token = await createMdmLinkToken("user-store-001");
  const who = await linkMdmChat(token, chatId);
  assert.equal(who?.storeId, "store-001");
  assert.equal((await findMdmIdentity(chatId))?.userId, "user-store-001");
  assert.equal(await linkMdmChat(token, chatId), null, "token is one-time");
  assert.equal(await linkMdmChat("bad token!", chatId), null);

  const other = await createMdmLinkToken("user-store-002");
  await linkMdmChat(other, chatId);
  assert.equal((await findMdmIdentity(chatId))?.userId, "user-store-002", "a chat acts as one panel user");

  await unlinkMdmChat(chatId);
  assert.equal(await findMdmIdentity(chatId), null);
});

test("debtors list overdue devices and the bot records the earliest unpaid entry", async () => {
  const device = await enrollDevice({
    imei: randomImei(),
    serialNumber: "SN-BOT",
    model: "Bot Phone",
    platform: "ANDROID",
    customerName: "Qarzdor",
    customerPhone: "+998901112233",
    totalDebt: 600_000,
    storeId: "store-001",
  });
  assert.ok(device && device !== "NO_CREDITS");
  // Demo DB only (tests run without Postgres): one overdue and one future entry.
  await withDb(
    async () => {
      throw new Error("tests expect the demo DB");
    },
    (db) => {
      const entry = (n: number, due: Date) => ({
        id: `sch-bot-${device.id}-${n}`,
        deviceId: device.id,
        dueDate: due.toISOString(),
        amount: 300_000,
        status: "PENDING" as const,
        paidAt: null,
        provider: null,
        transactionId: null,
      });
      db.paymentSchedules.push(entry(1, new Date(Date.now() - 86_400_000)), entry(2, new Date(Date.now() + 30 * 86_400_000)));
      writeDemoDb(db);
    },
  );

  const debtor = (await listDebtors("store-001")).find((d) => d.id === device.id);
  assert.ok(debtor, "overdue device is listed");
  assert.equal(debtor.overdue, 300_000);
  assert.equal(debtor.debt, 600_000);
  assert.equal((await listDebtors("store-002")).some((d) => d.id === device.id), false, "other stores never see it");

  assert.deepEqual(await payNextDue("store-002", device.id), { ok: false, error: "NOT_FOUND" }, "store may pay only its own devices");
  assert.deepEqual(await payNextDue("store-001", device.id), { ok: true, amount: 300_000 });
  assert.equal((await listDebtors("store-001")).some((d) => d.id === device.id), false, "no longer overdue");
});

test("bot route rejects calls without the shared secret and bad chat ids", async () => {
  const call = (headers: Record<string, string>, body: unknown) =>
    botPost(new NextRequest("http://localhost/mdm/api/bot", { method: "POST", headers, body: JSON.stringify(body) }));
  const prev = process.env.MDM_BOT_SECRET;
  process.env.MDM_BOT_SECRET = "s".repeat(32);
  try {
    assert.equal((await call({}, { action: "me", chatId: "1" })).status, 403);
    assert.equal((await call({ "x-bot-secret": "x".repeat(32) }, { action: "me", chatId: "1" })).status, 403);
    assert.equal((await call({ "x-bot-secret": "s".repeat(32) }, { action: "me", chatId: "abc" })).status, 400);
    const me = await call({ "x-bot-secret": "s".repeat(32) }, { action: "me", chatId: randomChat() });
    assert.deepEqual(await me.json(), { identity: null });
    assert.equal((await call({ "x-bot-secret": "s".repeat(32) }, { action: "debtors", chatId: randomChat() })).status, 404, "unlinked chat");
  } finally {
    process.env.MDM_BOT_SECRET = prev;
  }
});
