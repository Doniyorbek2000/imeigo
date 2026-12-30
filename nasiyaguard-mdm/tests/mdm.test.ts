import test from "node:test";
import assert from "node:assert/strict";
import { normalizeImei } from "../src/lib/imei";
import { prisma } from "../src/lib/prisma";
import { toRegistryStatus } from "../src/lib/registry-sync";
import {
  authenticateMdmUser,
  bindAgentToDevice,
  enrollDevice,
  findDeviceById,
  issueCommand,
  markPaymentPaid,
  retryPendingSyncs,
  setScheduleStatusManually,
  getStoreById,
  updateStore,
  withDb,
  writeDemoDb,
} from "../src/lib/store";

function randomImei(): string {
  const first14 = `35693803${String(Math.floor(Math.random() * 1_000_000)).padStart(6, "0")}`;
  for (let d = 0; d <= 9; d++) {
    if (normalizeImei(first14 + d)) return first14 + d;
  }
  throw new Error("unreachable");
}

test("IMEI Luhn validation", () => {
  assert.equal(normalizeImei("35-693803-564380-9"), "356938035643809");
  assert.equal(normalizeImei("356938035643808"), null);
  assert.equal(normalizeImei("12345"), null);
});

test("device status maps to registry status", () => {
  assert.equal(toRegistryStatus("ACTIVE"), "INSTALLMENT");
  assert.equal(toRegistryStatus("WARNING"), "INSTALLMENT");
  assert.equal(toRegistryStatus("LOCKED"), "MDM_LOCKED");
  assert.equal(toRegistryStatus("PAID_OFF"), "PAID_OFF");
});

test("login requires the real password (demo store too)", async () => {
  assert.ok(await authenticateMdmUser("malika@nasiyaguard.uz", "Store123!"));
  assert.equal(await authenticateMdmUser("malika@nasiyaguard.uz", "wrong"), null);
});

test("failed registry sync is remembered and retried", async () => {
  process.env.IMEI_REGISTRY_URL = "http://127.0.0.1:1";
  process.env.IMEI_REGISTRY_API_KEY = "k";
  try {
    const device = await enrollDevice({
      imei: randomImei(),
      serialNumber: "SN-RETRY",
      model: "Test Phone",
      platform: "ANDROID",
      customerName: "Test",
      customerPhone: "+998900000000",
      totalDebt: 1_000_000,
      storeId: "store-001",
    });
    assert.ok(device && device !== "NO_CREDITS");
    assert.equal((await findDeviceById(device.id))?.registrySynced, false);
  } finally {
    delete process.env.IMEI_REGISTRY_URL;
    delete process.env.IMEI_REGISTRY_API_KEY;
  }
  // Registry not configured counts as "nothing left to push", so the retry clears the flag.
  assert.ok((await retryPendingSyncs()) >= 1);
  assert.equal(await retryPendingSyncs(), 0);
});

test("payment is applied once per transaction and full payment unlocks as PAID_OFF", async () => {
  const device = await enrollDevice({
    imei: randomImei(),
    serialNumber: "SN-TEST",
    model: "Test Phone",
    platform: "ANDROID",
    customerName: "Test",
    customerPhone: "+998900000000",
    totalDebt: 1_000_000,
    storeId: "store-001",
  });
  assert.ok(device && device !== "NO_CREDITS");
  assert.equal(await enrollDevice({ ...device, storeId: "store-001" }), null, "duplicate IMEI rejected");

  await issueCommand({ deviceId: device.id, command: "LOCK", issuedBy: "test" });

  const tx = `TEST:${device.id}`;
  const first = await markPaymentPaid({ transactionId: tx, deviceId: device.id, amount: 1_000_000, provider: "CLICK" });
  assert.equal(first.outcome, "APPLIED");
  assert.equal(first.device?.status, "PAID_OFF");

  const again = await markPaymentPaid({ transactionId: tx, deviceId: device.id, amount: 1_000_000, provider: "CLICK" });
  assert.equal(again.outcome, "DUPLICATE");
  assert.equal(again.device?.paidAmount, 1_000_000);

  await issueCommand({ deviceId: device.id, command: "UNLOCK", issuedBy: "test" });
  const unlocked = await markPaymentPaid({ transactionId: tx, deviceId: device.id, amount: 1, provider: "CLICK" });
  assert.equal(unlocked.device?.status, "PAID_OFF", "UNLOCK of a fully paid device keeps PAID_OFF");
});

test("registry withdraw: DISABLED without config, FAILED when the registry is unreachable", async () => {
  const { withdrawFromImeiRegistry } = await import("../src/lib/registry-sync");
  const saved = { url: process.env.IMEI_REGISTRY_URL, key: process.env.IMEI_REGISTRY_API_KEY };
  try {
    delete process.env.IMEI_REGISTRY_URL;
    delete process.env.IMEI_REGISTRY_API_KEY;
    assert.equal(await withdrawFromImeiRegistry("dev-1"), "DISABLED");
    process.env.IMEI_REGISTRY_URL = "http://127.0.0.1:9"; // discard port: connection refused
    process.env.IMEI_REGISTRY_API_KEY = "k";
    assert.equal(await withdrawFromImeiRegistry("dev-1"), "FAILED");
  } finally {
    if (saved.url === undefined) delete process.env.IMEI_REGISTRY_URL;
    else process.env.IMEI_REGISTRY_URL = saved.url;
    if (saved.key === undefined) delete process.env.IMEI_REGISTRY_API_KEY;
    else process.env.IMEI_REGISTRY_API_KEY = saved.key;
  }
});

test("manual PAID moves the paid total, reaches PAID_OFF, and reverting reopens the debt", async () => {
  const device = await enrollDevice({
    imei: randomImei(),
    serialNumber: "SN-MANUAL",
    model: "Test Phone",
    platform: "ANDROID",
    customerName: "Test",
    customerPhone: "+998900000000",
    totalDebt: 500_000,
    storeId: "store-001",
  });
  assert.ok(device && device !== "NO_CREDITS");
  await issueCommand({ deviceId: device.id, command: "LOCK", issuedBy: "test" });

  // Demo-DB only (tests run without Postgres): add two schedule entries the way the POST route does.
  const ids = await withDb(
    async () => {
      throw new Error("tests expect the demo DB");
    },
    (db) => {
      const make = (n: number) => ({
        id: `sch-${device.id}-${n}`,
        deviceId: device.id,
        dueDate: new Date(2027, n, 1).toISOString(),
        amount: 250_000,
        status: "PENDING" as const,
        paidAt: null,
        provider: null,
        transactionId: null,
      });
      db.paymentSchedules.push(make(1), make(2));
      writeDemoDb(db);
      return [make(1).id, make(2).id];
    }
  );

  const first = await setScheduleStatusManually({ deviceId: device.id, scheduleId: ids[0], status: "PAID" });
  assert.equal(first.outcome, "UPDATED");
  if (first.outcome !== "UPDATED") return;
  assert.equal(first.previousDeviceStatus, "LOCKED", "route uses this to send UNLOCK");
  assert.equal(first.device.paidAmount, 250_000);
  assert.equal(first.device.status, "LOCKED", "lock state is cleared by the UNLOCK command, not here");
  assert.equal(first.schedule.provider, "MANUAL");

  const again = await setScheduleStatusManually({ deviceId: device.id, scheduleId: ids[0], status: "PAID" });
  assert.equal(again.outcome === "UPDATED" && again.device.paidAmount, 250_000, "re-marking PAID does not double count");

  const second = await setScheduleStatusManually({ deviceId: device.id, scheduleId: ids[1], status: "PAID" });
  assert.equal(second.outcome === "UPDATED" && second.device.status, "PAID_OFF");

  const reverted = await setScheduleStatusManually({ deviceId: device.id, scheduleId: ids[1], status: "PENDING" });
  assert.equal(reverted.outcome === "UPDATED" && reverted.device.status, "ACTIVE");
  assert.equal(reverted.outcome === "UPDATED" && reverted.device.paidAmount, 250_000);

  assert.equal(
    (await setScheduleStatusManually({ deviceId: "other-device", scheduleId: ids[0], status: "PAID" })).outcome,
    "NOT_FOUND",
    "an entry is only reachable through its own device"
  );
});

test("gateway-paid entries cannot be reverted by hand", async () => {
  const device = await enrollDevice({
    imei: randomImei(),
    serialNumber: "SN-GW",
    model: "Test Phone",
    platform: "ANDROID",
    customerName: "Test",
    customerPhone: "+998900000000",
    totalDebt: 1_000_000,
    storeId: "store-001",
  });
  assert.ok(device && device !== "NO_CREDITS");
  await markPaymentPaid({ transactionId: `CLICK:${device.id}`, deviceId: device.id, amount: 100_000, provider: "CLICK" });
  const scheduleId = await withDb(
    async () => {
      throw new Error("tests expect the demo DB");
    },
    (db) => db.paymentSchedules.find((s) => s.transactionId === `CLICK:${device.id}`)!.id
  );
  const res = await setScheduleStatusManually({ deviceId: device.id, scheduleId, status: "PENDING" });
  assert.equal(res.outcome, "GATEWAY_PAID");
});

test("an unpaid entry becomes overdue once its due day has ended in Tashkent", async () => {
  const { effectivePaymentStatus } = await import("../src/lib/payment-due");
  const due = { status: "PENDING", dueDate: "2026-12-15T00:00:00.000Z" };
  assert.equal(effectivePaymentStatus(due, Date.parse("2026-12-15T18:59:00Z")), "PENDING"); // 23:59 Tashkent, same day
  assert.equal(effectivePaymentStatus(due, Date.parse("2026-12-15T19:00:00Z")), "OVERDUE"); // 00:00 next day
  assert.equal(effectivePaymentStatus({ ...due, status: "PAID" }, Date.parse("2027-01-01Z")), "PAID");
});

const newDevice = (totalDebt: number) =>
  enrollDevice({
    imei: randomImei(),
    serialNumber: "SN-PAY",
    model: "Test Phone",
    platform: "ANDROID",
    customerName: "Test",
    customerPhone: "+998900000000",
    totalDebt,
    storeId: "store-001",
  });

test("a partial payment leaves the rest of the installment due; a paid-off phone can't be locked", async () => {
  const device = await newDevice(300_000);
  assert.ok(device && device !== "NO_CREDITS");
  const rowId = await withDb(
    async () => {
      throw new Error("tests expect the demo DB");
    },
    (db) => {
      const id = `sch-${device.id}`;
      db.paymentSchedules.push({ id, deviceId: device.id, dueDate: "2026-12-01T00:00:00.000Z", amount: 300_000, status: "PENDING", paidAt: null, provider: null, transactionId: null });
      writeDemoDb(db);
      return id;
    }
  );
  await markPaymentPaid({ transactionId: `CLICK:p1-${device.id}`, deviceId: device.id, amount: 100_000, provider: "CLICK" });
  const row = await withDb(async () => null, (db) => db.paymentSchedules.find((s) => s.id === rowId)!);
  assert.equal(row?.status, "PENDING");
  assert.equal(row?.amount, 200_000);

  await markPaymentPaid({ transactionId: `CLICK:p2-${device.id}`, deviceId: device.id, amount: 200_000, provider: "CLICK" });
  assert.equal((await findDeviceById(device.id))?.status, "PAID_OFF");
  assert.equal(await issueCommand({ deviceId: device.id, command: "LOCK", issuedBy: "test" }), null);
});

test("a gateway transaction leaves a state only once (Perform vs Cancel race)", async () => {
  const { saveGatewayTx, transitionGatewayTx } = await import("../src/lib/store");
  const id = `PAYME:race-${Date.now()}`;
  await saveGatewayTx({ id, provider: "PAYME", deviceId: "x", amount: 1000, state: 1, reason: null, createTime: new Date().toISOString(), performTime: null, cancelTime: null });
  assert.equal((await transitionGatewayTx(id, 1, { state: 2, performTime: new Date().toISOString() }))?.state, 2);
  assert.equal(await transitionGatewayTx(id, 1, { state: -1, reason: 3, cancelTime: new Date().toISOString() }), null);
});

test("each enrolled device uses one license credit; with none left enrolling is refused", async () => {
  await updateStore("store-003", { licenseCredits: 1 });
  const enroll = (imei: string) =>
    enrollDevice({ imei, serialNumber: "SN-LIC", model: "Test", platform: "ANDROID", customerName: "T", customerPhone: "+998900000000", totalDebt: 100_000, storeId: "store-003" });
  const imei = randomImei();
  const first = await enroll(imei);
  assert.ok(first && first !== "NO_CREDITS");
  assert.equal((await getStoreById("store-003"))?.licenseCredits, 0);
  assert.equal(await enroll(imei), null, "a duplicate is refused before any credit check");
  assert.equal(await enroll(randomImei()), "NO_CREDITS");
  assert.equal((await getStoreById("store-003"))?.licenseCredits, 0, "never below zero");
});

test("a store whose verification was withdrawn can unlock but not lock", async () => {
  await updateStore("store-003", { licenseCredits: 1, isVerified: false });
  const device = await enrollDevice({ imei: randomImei(), serialNumber: "SN-V", model: "Test", platform: "ANDROID", customerName: "T", customerPhone: "+998900000000", totalDebt: 100_000, storeId: "store-003" });
  assert.ok(device && device !== "NO_CREDITS");
  assert.equal(await issueCommand({ deviceId: device.id, command: "LOCK", issuedBy: "test" }), null);
  assert.ok(await issueCommand({ deviceId: device.id, command: "UNLOCK", issuedBy: "test" }));
});

test("one payment covering several installments marks them all and splits the last", async () => {
  const device = await newDevice(900_000);
  assert.ok(device && device !== "NO_CREDITS");
  const plan = ["2027-01-01", "2027-02-01", "2027-03-01"].map((day, i) => ({
    id: `multi-${i}-${device.id}`, deviceId: device.id, dueDate: `${day}T00:00:00.000Z`, amount: 300_000,
    status: "PENDING" as const, paidAt: null, provider: null, transactionId: null,
  }));
  await withDb(
    async () => void (await prisma.paymentSchedule.createMany({ data: plan })),
    (db) => {
      db.paymentSchedules.push(...plan);
      writeDemoDb(db);
    }
  );
  const pay = { deviceId: device.id, amount: 500_000, provider: "PAYME" as const, transactionId: `PAYME:multi-${device.id}` };

  assert.equal((await markPaymentPaid(pay)).outcome, "APPLIED");
  assert.equal((await markPaymentPaid(pay)).outcome, "DUPLICATE");

  const rows = await withDb<{ id: string; amount: number; status: string }[]>(
    () => prisma.paymentSchedule.findMany({ where: { deviceId: device.id } }),
    (db) => db.paymentSchedules.filter((r) => r.deviceId === device.id)
  );
  const row = (i: number) => rows.find((r) => r.id === plan[i].id);
  assert.equal(row(0)?.status, "PAID");
  assert.deepEqual([row(1)?.status, row(1)?.amount], ["PENDING", 100_000]);
  assert.deepEqual([row(2)?.status, row(2)?.amount], ["PENDING", 300_000]);
  const paid = rows.filter((r) => r.status === "PAID").reduce((sum, r) => sum + r.amount, 0);
  assert.equal(paid, pay.amount);
  assert.equal((await findDeviceById(device.id))?.paidAmount, pay.amount);
});

test("the iPhone agent enrolls without an IMEI, an Android one can't", async () => {
  const { POST } = await import("../src/app/api/device/enroll/route");
  const { NextRequest } = await import("next/server");
  const call = async (platform: "IOS" | "ANDROID") => {
    const device = await enrollDevice({
      imei: randomImei(), serialNumber: "SN-AGENT", model: "Test Phone", platform,
      customerName: "Test", customerPhone: "+998900000000", totalDebt: 100_000, storeId: "store-001",
    });
    assert.ok(device && device !== "NO_CREDITS");
    const res = await POST(new NextRequest("http://x/api/device/enroll", {
      method: "POST", body: JSON.stringify({ enrollmentCode: device.enrollmentCode, imei: "" }),
    }));
    return { device, status: res.status, body: await res.json() };
  };
  const ios = await call("IOS");
  assert.equal(ios.status, 200);
  assert.equal(ios.body.deviceId, ios.device.id);
  assert.equal((await call("ANDROID")).status, 409);
});

test("an Android phone enrolls with either of its two IMEIs, but not with another one", async () => {
  const [imei, imei2] = [randomImei(), randomImei()];
  const device = await enrollDevice({
    imei, imei2, serialNumber: "SN-DUAL", model: "Test Phone", platform: "ANDROID",
    customerName: "Test", customerPhone: "+998900000000", totalDebt: 100_000, storeId: "store-001",
  });
  assert.ok(device && device !== "NO_CREDITS");
  const bind = (value: string) =>
    bindAgentToDevice({ enrollmentCode: device.enrollmentCode, imei: value, fcmToken: null });
  assert.equal(typeof (await bind(imei)), "object");
  assert.equal(typeof (await bind(imei2)), "object");
  assert.equal(await bind(randomImei()), "IMEI_MISMATCH");
  assert.equal(await bind(""), "IMEI_MISMATCH");
});

test("a phone the store deleted is told explicitly that it is released", async () => {
  const { GET } = await import("../src/app/api/device/status/route");
  const { NextRequest } = await import("next/server");
  const res = await GET(new NextRequest("http://x/api/device/status?code=ENC-DELETED&battery=50"));
  assert.equal(res.status, 404);
  assert.equal((await res.json()).released, true);
});

test("the panel learns whether the phone can hold its lock screen; an older agent changes nothing", async () => {
  const { GET } = await import("../src/app/api/device/status/route");
  const { NextRequest } = await import("next/server");
  const { findDeviceById } = await import("../src/lib/store");
  const device = await enrollDevice({
    imei: randomImei(), serialNumber: "SN-PROT", model: "Test Phone", platform: "ANDROID",
    customerName: "Test", customerPhone: "+998900000000", totalDebt: 100_000, storeId: "store-001",
  });
  assert.ok(device && device !== "NO_CREDITS");
  const beat = async (extra: string) => {
    await GET(new NextRequest(`http://x/api/device/status?code=${device.enrollmentCode}&battery=50${extra}`));
    return (await findDeviceById(device.id))?.isProtected ?? null;
  };
  assert.equal(await beat(""), null);
  assert.equal(await beat("&protected=0"), false);
  assert.equal(await beat(""), false);
  assert.equal(await beat("&protected=1"), true);
});

test("the provisioning QR carries what the Android setup wizard needs", async () => {
  const { generateProvisioningQr } = await import("../src/lib/provisioning");
  const { json } = await generateProvisioningQr({
    serverUrl: "https://example.uz/mdm", storeId: "s1", enrollmentCode: "ENC-1",
    apkUrl: "https://example.uz/agent.apk", apkChecksum: "abc",
  });
  assert.equal(json["android.app.extra.PROVISIONING_DEVICE_ADMIN_SIGNATURE_CHECKSUM"], "abc");
  assert.equal(json["android.app.extra.PROVISIONING_LEAVE_ALL_SYSTEM_APPS_ENABLED"], true);
  assert.ok(!("android.app.extra.PROVISIONING_WIFI_SSID" in json));
  assert.deepEqual(json["android.app.extra.PROVISIONING_ADMIN_EXTRAS_BUNDLE"], {
    server_url: "https://example.uz/mdm", store_id: "s1", enrollment_code: "ENC-1",
  });
});
