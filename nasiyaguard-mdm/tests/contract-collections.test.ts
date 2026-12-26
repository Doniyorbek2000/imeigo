import test from "node:test";
import assert from "node:assert/strict";
import { addCollectionNote, collectionRows, dailyReport, promiseState } from "../src/lib/collections";
import { contractsForPhone, createContract, getContract, signContract } from "../src/lib/contract";
import { normalizeImei } from "../src/lib/imei";
import { reminderStage, sendNotices } from "../src/lib/notices";
import { DAY_MS, parseDay, tashkentDay } from "../src/lib/payment-due";
import { buildPlan } from "../src/lib/plan";
import { enrollDevice, getStoreById, setScheduleStatusManually, withDb, writeDemoDb } from "../src/lib/store";

let serial = 0;
const at = (ms: number) => new Date(ms).toISOString();

async function sell(dueInDays: number, phone: string, now = Date.now()) {
  const first14 = `35990022${String(++serial).padStart(6, "0")}`;
  const imei = Array.from({ length: 10 }, (_, d) => first14 + d).find((i) => normalizeImei(i))!;
  const device = await enrollDevice({
    imei, serialNumber: "", model: "Contract Phone", platform: "ANDROID", customerName: "Xaridor", customerPhone: phone,
    totalDebt: 300_000, storeId: "store-001", plan: buildPlan(300_000, 3, tashkentDay(now + dueInDays * DAY_MS))!,
  });
  assert.ok(device && device !== "NO_CREDITS");
  return device;
}

test("only the buyer and the guarantor sign, each once, and only the text they were shown", async () => {
  const [buyer, guarantor] = ["+998901110001", "+998901110002"];
  const device = await sell(10, buyer);
  const draft = await createContract(device, { downPayment: 50_000, guarantor: null });
  const contract = await createContract(device, { downPayment: 50_000, guarantor: { name: "Kafil", phone: guarantor } });
  assert.ok(typeof draft === "object" && typeof contract === "object");
  assert.match(contract.text, /Umumiy narx: 350 000 so'm.*Bo'lib to'lanadigan summa: 300 000 so'm/);
  assert.match(contract.text, /3\) .*: 100 000 so'm/);

  const sign = (phone: string, textHash = contract.textHash) => signContract({ id: contract.id, phone, textHash, ip: "1.1.1.1", userAgent: "test" });
  assert.equal(await sign("+998901119999"), false, "a stranger");
  assert.equal(await sign(buyer, draft.textHash), false, "a text that was replaced");
  assert.equal(await sign(buyer), true);
  assert.equal(await sign(buyer), false, "twice");
  assert.equal((await contractsForPhone(guarantor))[0].role, "GUARANTOR");
  assert.equal(await sign(guarantor), true);
  const saved = await getContract(device.id);
  assert.ok(saved?.buyerSignedAt && saved.guarantorSignedAt && saved.buyerSignedIp === "1.1.1.1");
  assert.equal(await createContract(device, { downPayment: 0, guarantor: null }), "SIGNED", "a signed contract is never rewritten");
});

test("late payers are listed by days late, and a promise is kept by a payment in time", async () => {
  const device = await sell(-10, "+998901110003");
  await addCollectionNote({ deviceId: device.id, kind: "PROMISE", text: "", promiseDate: parseDay(tashkentDay(Date.now())), author: "test" });
  const row = async () => (await collectionRows("store-001")).find((r) => r.deviceId === device.id);
  assert.deepEqual([(await row())?.daysLate, (await row())?.overdue, (await row())?.promise?.state], [10, 100_000, "WAITING"]);
  const before = await dailyReport("store-001");

  const rows = await withDb<{ id: string }[]>(async () => [], (db) => db.paymentSchedules.filter((s) => s.deviceId === device.id));
  await setScheduleStatusManually({ deviceId: device.id, scheduleId: rows[0].id, status: "PAID" });
  assert.equal(await row(), undefined);
  const after = await dailyReport("store-001");
  assert.equal(after.payments.sum - before.payments.sum, 100_000);
  assert.equal(before.overdue.sum - after.overdue.sum, 100_000);
  assert.equal(after.promises.kept - before.promises.kept, 1);

  const note = { createdAt: "2027-01-01T05:00:00.000Z", promiseDate: "2027-01-05T07:00:00.000Z" };
  const now = Date.parse("2027-01-06T10:00:00.000Z");
  assert.equal(promiseState(note, [{ paidAt: "2026-12-31T05:00:00.000Z" }, { paidAt: "2027-01-05T19:30:00.000Z" }], now), "BROKEN");
  assert.equal(promiseState(note, [{ paidAt: "2027-01-05T18:30:00.000Z" }], now), "KEPT");
});

test("each reminder and report goes out once, waits when delivery fails, and never at night", async (t) => {
  assert.deepEqual([3, 2, 1, 0, -1, -2].map((d) => reminderStage(at(Date.now() + d * DAY_MS), Date.now())), ["D-3", null, "D-1", "D0", "D+1", null]);

  const env = { ...process.env };
  t.after(() => { process.env = env; });
  process.env.MDM_BOT_SECRET = "test";
  const phone = "+998901110004";
  // 10:00, 20:30 and 03:00 of a day far from the other tests' data.
  const morning = Date.parse(`${tashkentDay(Date.now() + 40 * DAY_MS)}T05:00:00.000Z`);
  await sell(1, phone, morning);
  await withDb<void>(async () => undefined, (db) => {
    db.users = db.users.map((u) => (u.storeId === "store-001" ? { ...u, webUserId: "web-1" } : u));
    writeDemoDb(db);
  });
  let isUp = false;
  const sent: { phone?: string; webUserId?: string; text: string }[] = [];
  t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    if (!isUp) return new Response("", { status: 503 });
    sent.push(JSON.parse(String(init.body)));
    return Response.json({ found: true });
  });
  const mine = () => sent.filter((m) => m.phone === phone).length;

  await sendNotices(morning - 7 * 3_600_000);
  await sendNotices(morning);
  assert.equal(mine(), 0);
  isUp = true;
  await sendNotices(morning);
  await sendNotices(morning);
  assert.equal(mine(), 1);
  assert.match(sent.find((m) => m.phone === phone)!.text, /100.000 so'm/);

  const report = () => sent.filter((m) => m.text.startsWith("📊")).length;
  await sendNotices(morning + 10.5 * 3_600_000);
  await sendNotices(morning + 10.6 * 3_600_000);
  assert.equal(report(), 1);
  assert.equal(sent.find((m) => m.text.startsWith("📊"))?.webUserId, "web-1");
  assert.equal((await getStoreById("store-001"))?.lastReportDay, tashkentDay(morning));
});
