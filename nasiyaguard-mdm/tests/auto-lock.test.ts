import test from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { autoLockAt, lockOverduePhones, phoneTerms } from "../src/lib/auto-lock";
import { createContract } from "../src/lib/contract";
import { getAgentRelease } from "../src/lib/agent-release";
import { normalizeImei } from "../src/lib/imei";
import { buildPlan } from "../src/lib/plan";
import { enrollDevice, findDeviceById, issueCommand, setScheduleStatusManually, updateStore, withDb } from "../src/lib/store";

const DAY = 86_400_000;
const at = (ms: number) => new Date(ms).toISOString();
let serial = 0;

function nextImei(): string {
  const first14 = `35880011${String(++serial).padStart(6, "0")}`;
  return Array.from({ length: 10 }, (_, d) => first14 + d).find((i) => normalizeImei(i))!;
}

async function sell(dueInDays: number, platform: "ANDROID" | "IOS" = "ANDROID") {
  const day = at(Date.now() + dueInDays * DAY).slice(0, 10);
  const device = await enrollDevice({
    imei: nextImei(), serialNumber: "", model: "Test", platform, customerName: "Test",
    customerPhone: "+998900000000", totalDebt: 300_000, storeId: "store-001", plan: buildPlan(300_000, 3, day)!,
  });
  assert.ok(device && device !== "NO_CREDITS");
  return device;
}

test("the plan adds up to the debt, keeps the day and falls back to a short month's end", () => {
  const plan = buildPlan(1_000_000, 3, "2027-01-31")!;
  assert.deepEqual(plan.map((p) => p.dueDate.slice(0, 10)), ["2027-01-31", "2027-02-28", "2027-03-31"]);
  assert.deepEqual(plan.map((p) => p.amount), [333_000, 333_000, 334_000]);
  assert.deepEqual(buildPlan(500, 2, "2026-12-31")!.map((p) => [p.dueDate.slice(0, 10), p.amount]), [["2026-12-31", 250], ["2027-01-31", 250]]);
  for (const [total, months, day] of [[100, 0, "2027-01-01"], [100, 37, "2027-01-01"], [2, 3, "2027-01-01"], [100, 1, "2027-02-30"], [100, 1, ""]] as const) {
    assert.equal(buildPlan(total, months, day), null);
  }
});

test("a phone locks N full days after the due day; a manual unlock gives N more", () => {
  const due = "2027-01-10T07:00:00.000Z";
  // Due 10 January, 3 days: 11, 12, 13 January are left, it locks as the 14th begins in Tashkent.
  assert.equal(at(autoLockAt({ oldestDue: due, lastUnlockAt: null, days: 3 })!), "2027-01-13T19:00:00.000Z");
  assert.equal(at(autoLockAt({ oldestDue: due, lastUnlockAt: "2027-01-20T10:00:00.000Z", days: 3 })!), "2027-01-23T10:00:00.000Z");
  assert.equal(at(autoLockAt({ oldestDue: due, lastUnlockAt: "2026-12-01T10:00:00.000Z", days: 3 })!), "2027-01-13T19:00:00.000Z");
  assert.equal(autoLockAt({ oldestDue: due, lastUnlockAt: null, days: null }), null);
  assert.equal(autoLockAt({ oldestDue: null, lastUnlockAt: null, days: 3 }), null);
});

test("overdue phones lock only when the store turned it on, and paying lifts it", async () => {
  const [late, fresh] = [await sell(-10), await sell(5)];
  assert.equal(await lockOverduePhones(), 0);
  assert.equal((await phoneTerms(late)).lockAt, null);

  await updateStore("store-001", { autoLockDays: 3 });
  await lockOverduePhones();
  assert.equal((await findDeviceById(late.id))?.status, "LOCKED");
  assert.equal((await findDeviceById(fresh.id))?.status, "ACTIVE");
  assert.deepEqual((await phoneTerms(fresh)).nextPayment?.amount, 100_000);

  // The store forgives a few days: the job must not lock it straight back.
  await issueCommand({ deviceId: late.id, command: "UNLOCK", issuedBy: "test" });
  await lockOverduePhones();
  assert.equal((await findDeviceById(late.id))?.status, "ACTIVE");
  await lockOverduePhones(Date.now() + 4 * DAY);
  assert.equal((await findDeviceById(late.id))?.status, "LOCKED");

  const rows = await withDb<{ id: string }[]>(async () => [], (db) => db.paymentSchedules.filter((s) => s.deviceId === late.id));
  for (const row of rows) await setScheduleStatusManually({ deviceId: late.id, scheduleId: row.id, status: "PAID" });
  const paid = (await findDeviceById(late.id))!;
  assert.equal(paid.status, "PAID_OFF");
  assert.deepEqual(await phoneTerms(paid), { lockAt: null, nextPayment: null });
  await updateStore("store-001", { autoLockDays: null });
});

test("an iPhone is never shown as locked: nothing can lock it, by hand or by the timer", async () => {
  const iphone = await sell(-40, "IOS");
  await updateStore("store-001", { autoLockDays: 1 });
  await lockOverduePhones();
  for (const command of ["LOCK", "GET_LOCATION", "SEND_REMINDER"] as const) {
    assert.equal(await issueCommand({ deviceId: iphone.id, command, issuedBy: "test" }), null);
  }
  assert.equal((await findDeviceById(iphone.id))?.status, "ACTIVE");
  assert.equal((await phoneTerms(iphone)).lockAt, null);
  assert.ok(await issueCommand({ deviceId: iphone.id, command: "UNLOCK", issuedBy: "test" }));
  const contract = await createContract(iphone, { downPayment: 0, guarantor: null });
  assert.ok(typeof contract === "object");
  assert.doesNotMatch(contract.text, /cheklashi|ilova/);
  const android = await createContract(await sell(5), { downPayment: 0, guarantor: null });
  assert.ok(typeof android === "object");
  assert.match(android.text, /masofadan vaqtincha cheklashi[^]*boshqaruv ilovasi/);
  await updateStore("store-001", { autoLockDays: null });
});

test("an unverified store's phones never lock by themselves", async () => {
  const late = await sell(-40);
  await updateStore("store-001", { autoLockDays: 1, isVerified: false });
  await lockOverduePhones();
  assert.equal((await findDeviceById(late.id))?.status, "ACTIVE");
  assert.equal((await phoneTerms(late)).lockAt, null);
  await updateStore("store-001", { autoLockDays: null, isVerified: true });
});

test("the agent release is used only when both files are there and valid", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "agent-"));
  try {
    process.env.ANDROID_AGENT_DIR = dir;
    assert.equal(await getAgentRelease(), null);
    fs.writeFileSync(path.join(dir, "agent.apk"), "apk");
    fs.writeFileSync(path.join(dir, "agent.json"), JSON.stringify({ versionCode: 2, versionName: "1.1", signatureChecksum: "short" }));
    assert.equal(await getAgentRelease(), null);
    fs.writeFileSync(path.join(dir, "agent.json"), JSON.stringify({ versionCode: 2, versionName: "1.1", signatureChecksum: "a".repeat(43) }));
    assert.equal((await getAgentRelease())?.versionCode, 2);
    const { GET } = await import("../src/app/api/agent/apk/route");
    assert.equal(await (await GET()).text(), "apk");
  } finally {
    delete process.env.ANDROID_AGENT_DIR;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
