/**
 * NasiyaGuard MDM — dual-mode data store
 * Uses PostgreSQL (Prisma) when available; in development (or ENABLE_DEMO_FALLBACK=true)
 * falls back to a local JSON demo store. In production without the flag, DB errors are thrown.
 */

import type { PlanEntry } from "./plan";
import * as net from "net";
import * as fs from "fs";
import * as path from "path";
import * as crypto from "crypto";
import type { Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { splitPayment } from "./payment-split";
import { prisma } from "./prisma";
import { syncToImeiRegistry } from "./registry-sync";
import { normalizeUzPhone, type NewStoreInput } from "./new-store";

// ─── Types ───────────────────────────────────────────────────────────────────

export type DeviceStatus = "ACTIVE" | "LOCKED" | "WARNING" | "PAID_OFF";
export type DevicePlatform = "ANDROID" | "IOS";
export type PaymentStatus = "PAID" | "PENDING" | "OVERDUE";
export type MdmCommandType = "LOCK" | "UNLOCK" | "SEND_REMINDER" | "GET_LOCATION";
export type UserRole = "SUPER_ADMIN" | "STORE_ADMIN" | "STORE_SELLER" | "STORE_COLLECTOR";

export interface StoredStore {
  id: string;
  name: string;
  ownerName: string;
  phone: string;
  city: string;
  licenseCredits: number;
  isVerified: boolean;
  /** Days after a missed payment until the phone locks by itself; null = off. */
  autoLockDays?: number | null;
  /** Automatic Telegram/app notices; missing (old demo rows) = on. */
  autoNotices?: boolean;
  lastReportDay?: string | null;
  lastPromiseDay?: string | null;
  createdAt: string;
}

export interface StoredUser {
  id: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  storeId: string | null;
  telegramChatId?: string | null;
  telegramLinkToken?: string | null;
  webUserId?: string | null;
  name?: string | null;
  branchId?: string | null;
  disabledAt?: string | null;
  createdAt: string;
}

export interface StoredDevice {
  id: string;
  imei: string;
  imei2?: string | null;
  /** false = last push to the IMEI registry failed; retryPendingSyncs() tries again. */
  registrySynced?: boolean;
  serialNumber: string;
  model: string;
  platform: DevicePlatform;
  fcmToken: string | null;
  enrollmentCode: string;
  customerName: string;
  customerPhone: string;
  status: DeviceStatus;
  totalDebt: number;
  paidAmount: number;
  downPayment?: number;
  lastSeen: string | null;
  batteryPercent: number | null;
  latitude: number | null;
  longitude: number | null;
  lockMessage: string | null;
  /** Whether the agent can hold its lock screen; null when it never said. */
  isProtected?: boolean | null;
  storeId: string;
  createdAt: string;
}

export interface StoredPaymentSchedule {
  id: string;
  deviceId: string;
  dueDate: string;
  amount: number;
  status: PaymentStatus;
  paidAt: string | null;
  provider: string | null;
  transactionId: string | null;
  remindedStage?: string | null;
}

export interface StoredContract {
  id: string;
  deviceId: string;
  number: string;
  text: string;
  textHash: string;
  buyerPhone: string;
  buyerSignedAt: string | null;
  buyerSignedIp: string | null;
  buyerSignedAgent: string | null;
  guarantorName: string | null;
  guarantorPhone: string | null;
  guarantorSignedAt: string | null;
  guarantorSignedIp: string | null;
  guarantorSignedAgent: string | null;
  createdAt: string;
}

export type CollectionKind = "CALL" | "VISIT" | "PROMISE" | "NOTE";

export interface StoredCollectionNote {
  id: string;
  deviceId: string;
  kind: CollectionKind;
  text: string;
  promiseDate: string | null;
  author: string;
  createdAt: string;
}

export interface StoredCommandLog {
  id: string;
  deviceId: string;
  command: MdmCommandType;
  issuedBy: string;
  executedAt: string | null;
  createdAt: string;
}

export interface StoredGatewayTx {
  id: string;
  provider: string;
  deviceId: string;
  amount: number;
  state: 1 | 2 | -1 | -2;
  reason: number | null;
  /** Payme's own `time` of the transaction; missing on rows saved before it was kept. */
  paymeTime?: string | null;
  createTime: string;
  performTime: string | null;
  cancelTime: string | null;
}

export interface LocalDemoDb {
  stores: StoredStore[];
  users: StoredUser[];
  devices: StoredDevice[];
  paymentSchedules: StoredPaymentSchedule[];
  commandLogs: StoredCommandLog[];
  gatewayTransactions?: StoredGatewayTx[];
  contracts?: StoredContract[];
  collectionNotes?: StoredCollectionNote[];
  /** Per-store Payme/Click keys, kept apart from `stores` so they never travel with a store object. */
  storeGateways?: Record<string, import("./store-gateway").StoreGateway>;
  storeLogos?: Record<string, { png: string; updatedAt: string }>;
}

// ─── PostgreSQL reachability probe ───────────────────────────────────────────

let pgReachable: boolean | null = null;
let pgLastCheck = 0;
const PG_CACHE_MS = 15_000;
const PG_PROBE_TIMEOUT_MS = 250;

function isFallbackAllowed(): boolean {
  if (process.env.ENABLE_DEMO_FALLBACK === "false") return false;
  return process.env.ENABLE_DEMO_FALLBACK === "true" || process.env.NODE_ENV !== "production";
}

function dbHostPort(): { host: string; port: number } | null {
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return { host: parsed.hostname || "localhost", port: Number(parsed.port) || 5432 };
  } catch {
    return null;
  }
}

function isPostgresReachable(): Promise<boolean> {
  const now = Date.now();
  if (pgReachable !== null && now - pgLastCheck < PG_CACHE_MS) {
    return Promise.resolve(pgReachable);
  }
  const target = dbHostPort();
  if (!target) {
    pgReachable = false;
    pgLastCheck = now;
    return Promise.resolve(false);
  }
  return new Promise((resolve) => {
    const sock = net.createConnection(target);
    const done = (val: boolean) => {
      pgReachable = val;
      pgLastCheck = Date.now();
      sock.removeAllListeners();
      sock.destroy();
      resolve(val);
    };
    sock.setTimeout(PG_PROBE_TIMEOUT_MS);
    sock.once("connect", () => done(true));
    sock.once("error", () => done(false));
    sock.once("timeout", () => done(false));
  });
}

// ─── Local demo DB helpers ────────────────────────────────────────────────────

// Tests point DEMO_DB_PATH at a throwaway file so they never touch the developer's demo data.
const DEMO_DB_PATH = process.env.DEMO_DB_PATH || path.join(process.cwd(), ".local-demo-db.json");

async function readDemoDb(): Promise<LocalDemoDb> {
  if (!fs.existsSync(DEMO_DB_PATH)) {
    const { buildDemoSeed } = await import("./demo-seed");
    const seed = await buildDemoSeed();
    writeDemoDb(seed);
    return seed;
  }
  return JSON.parse(fs.readFileSync(DEMO_DB_PATH, "utf8")) as LocalDemoDb;
}

export function writeDemoDb(db: LocalDemoDb): void {
  fs.writeFileSync(DEMO_DB_PATH, JSON.stringify(db, null, 2), "utf8");
}

function nanoid(): string {
  return crypto.randomBytes(10).toString("hex");
}

/** Unguessable code: it is the agent's only credential for /api/device/status. */
export function newEnrollmentCode(): string {
  return `ENC-${crypto.randomBytes(12).toString("base64url")}`;
}

// ─── withDb wrapper ───────────────────────────────────────────────────────────

export async function withDb<T>(
  prismaFn: () => Promise<T>,
  demoFn: (db: LocalDemoDb) => T
): Promise<T> {
  const fallback = isFallbackAllowed();
  if (!fallback || (await isPostgresReachable())) {
    try {
      return await prismaFn();
    } catch (err) {
      if (!fallback) throw err;
      console.error("[store] Prisma failed, using demo DB:", err);
    }
  }
  return demoFn(await readDemoDb());
}

// ─── Auth ─────────────────────────────────────────────────────────────────────

export async function authenticateMdmUser(
  emailInput: string,
  password: string
): Promise<{ user: StoredUser; store: StoredStore | null } | null> {
  // Exact login first (the super admin's is a bare number), then a staff phone typed in any form.
  const email = emailInput.trim().toLowerCase();
  const found = (await findLogin(email)) ?? (await findLogin(normalizeUzPhone(email) ?? ""));
  if (!found || found.user.disabledAt) return null;
  const ok = await bcrypt.compare(password, found.user.passwordHash);
  return ok ? found : null;
}

async function findLogin(email: string): Promise<{ user: StoredUser; store: StoredStore | null } | null> {
  if (!email) return null;
  return withDb<{ user: StoredUser; store: StoredStore | null } | null>(
    async () => {
      const user = await prisma.user.findUnique({ where: { email }, include: { store: true } });
      if (!user) return null;
      return {
        user: {
          id: user.id,
          email: user.email,
          passwordHash: user.passwordHash,
          role: user.role as UserRole,
          storeId: user.storeId,
          disabledAt: user.disabledAt?.toISOString() ?? null,
          createdAt: user.createdAt.toISOString(),
        },
        store: user.store ? toStoredStore(user.store) : null,
      };
    },
    (db) => {
      const user = db.users.find((u) => u.email.toLowerCase() === email);
      if (!user) return null;
      const store = user.storeId ? (db.stores.find((s) => s.id === user.storeId) ?? null) : null;
      return { user, store };
    }
  );
}

// ─── Store lookups ────────────────────────────────────────────────────────────

export async function getStoreById(storeId: string): Promise<StoredStore | null> {
  return withDb(
    async () => {
      const s = await prisma.store.findUnique({ where: { id: storeId } });
      return s ? toStoredStore(s) : null;
    },
    (db) => db.stores.find((s) => s.id === storeId) ?? null
  );
}

/** Push the device's current credit status to the public IMEI registry; remember failures for retry. */
/** Never throws: a failed push is marked registrySynced=false and retried, so callers (enroll, payments) don't 500. */
async function syncDevice(device: StoredDevice): Promise<void> {
  try {
    await syncDeviceOnce(device);
  } catch (err) {
    console.error("[registry-sync]", device.id, err);
    await withDb(
      async () => {
        await prisma.device.update({ where: { id: device.id }, data: { registrySynced: false } });
      },
      (db) => {
        const d = db.devices.find((x) => x.id === device.id);
        if (d) {
          d.registrySynced = false;
          writeDemoDb(db);
        }
      }
    ).catch(() => undefined);
  }
}

async function syncDeviceOnce(device: StoredDevice): Promise<void> {
  const store = await getStoreById(device.storeId);
  const result = await syncToImeiRegistry({
    imei: device.imei,
    imei2: device.imei2 ?? null,
    serialNumber: device.serialNumber,
    model: device.model,
    status: device.status,
    storeName: store?.name ?? "NasiyaGuard do'koni",
    storePhone: store?.phone ?? "",
    externalRef: device.id,
  });
  const synced = result !== "FAILED";
  // A still-failing retry is written too: it bumps updatedAt, so the oldest-first retry batch moves on.
  if (synced && device.registrySynced !== false) return;
  await withDb(
    async () => {
      await prisma.device.update({ where: { id: device.id }, data: { registrySynced: synced } });
    },
    (db) => {
      const d = db.devices.find((x) => x.id === device.id);
      if (d) {
        d.registrySynced = synced;
        writeDemoDb(db);
      }
    }
  );
}

const RETRY_BATCH = 50;

/** Re-pushes devices whose last registry sync failed. Called on a timer from instrumentation.ts. */
export async function retryPendingSyncs(): Promise<number> {
  const pending = await withDb(
    async () =>
      (await prisma.device.findMany({ where: { registrySynced: false }, orderBy: { updatedAt: "asc" }, take: RETRY_BATCH })).map(
        toStoredDevice
      ),
    (db) => db.devices.filter((d) => d.registrySynced === false).slice(0, RETRY_BATCH)
  );
  for (const device of pending) await syncDevice(device);
  return pending.length;
}

// ─── Device operations ────────────────────────────────────────────────────────

export async function getStoreDevices(storeId: string): Promise<{
  devices: StoredDevice[];
  schedules: StoredPaymentSchedule[];
  commands: StoredCommandLog[];
}> {
  return withDb(
    async () => {
      const devices = await prisma.device.findMany({
        where: { storeId },
        orderBy: { createdAt: "desc" },
      });
      const deviceIds = devices.map((d) => d.id);
      const [schedules, commands] = await Promise.all([
        prisma.paymentSchedule.findMany({
          where: { deviceId: { in: deviceIds } },
          orderBy: { dueDate: "asc" },
        }),
        prisma.commandLog.findMany({
          where: { deviceId: { in: deviceIds } },
          orderBy: { createdAt: "desc" },
          take: 50,
        }),
      ]);
      return {
        devices: devices.map(toStoredDevice),
        schedules: schedules.map(toStoredSchedule),
        commands: commands.map(toStoredCommand),
      };
    },
    (db) => {
      const devices = db.devices.filter((d) => d.storeId === storeId);
      const deviceIds = new Set(devices.map((d) => d.id));
      return {
        devices,
        schedules: db.paymentSchedules.filter((s) => deviceIds.has(s.deviceId)),
        // Newest first, matching the Prisma path.
        commands: db.commandLogs
          .filter((c) => deviceIds.has(c.deviceId))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      };
    }
  );
}

export async function findDeviceById(id: string): Promise<StoredDevice | null> {
  return withDb(
    async () => {
      const d = await prisma.device.findUnique({ where: { id } });
      return d ? toStoredDevice(d) : null;
    },
    (db) => db.devices.find((d) => d.id === id) ?? null
  );
}

export async function findDeviceByImei(imei: string): Promise<StoredDevice | null> {
  return withDb(
    async () => {
      const d = await prisma.device.findUnique({ where: { imei } });
      return d ? toStoredDevice(d) : null;
    },
    (db) => db.devices.find((d) => d.imei === imei) ?? null
  );
}

export async function findDeviceByEnrollmentCode(code: string): Promise<StoredDevice | null> {
  return withDb(
    async () => {
      const d = await prisma.device.findUnique({ where: { enrollmentCode: code } });
      return d ? toStoredDevice(d) : null;
    },
    (db) => db.devices.find((d) => d.enrollmentCode === code) ?? null
  );
}

/**
 * Store admin registers a device sold on installment; each device uses one of the store's license credits.
 * Returns null if the IMEI already exists, "NO_CREDITS" when the store has none left.
 */
export async function enrollDevice(data: {
  imei: string;
  imei2?: string | null;
  serialNumber: string;
  model: string;
  platform: DevicePlatform;
  customerName: string;
  customerPhone: string;
  totalDebt: number;
  downPayment?: number;
  storeId: string;
  /** Monthly payments agreed at the sale. */
  plan?: PlanEntry[];
}): Promise<StoredDevice | null | "NO_CREDITS"> {
  const { plan = [], ...fields } = data;
  // Either SIM slot of the new phone must not already be any device's IMEI1 or IMEI2.
  const imeis = data.imei2 ? [data.imei, data.imei2] : [data.imei];
  const taken = await withDb(
    async () => (await prisma.device.count({ where: { OR: [{ imei: { in: imeis } }, { imei2: { in: imeis } }] } })) > 0,
    (db) => db.devices.some((d) => imeis.includes(d.imei) || (d.imei2 != null && imeis.includes(d.imei2)))
  );
  if (taken) return null;
  const enrollmentCode = newEnrollmentCode();
  const device = await withDb<StoredDevice | null | "NO_CREDITS">(
    async () => {
      try {
        // Credit and device in one transaction: a failed create (duplicate IMEI) gives the credit back.
        return await prisma.$transaction(async (tx) => {
          const charged = await tx.store.updateMany({
            where: { id: data.storeId, licenseCredits: { gt: 0 } },
            data: { licenseCredits: { decrement: 1 } },
          });
          if (charged.count !== 1) return "NO_CREDITS" as const;
          const d = await tx.device.create({
            data: {
              ...fields,
              enrollmentCode,
              status: "ACTIVE",
              paidAmount: 0,
              paymentSchedules: { create: plan.map((p) => ({ dueDate: new Date(p.dueDate), amount: p.amount })) },
            },
          });
          return toStoredDevice(d);
        });
      } catch (err) {
        // Two stores enrolling the same IMEI at once: the loser gets "already registered" (409), not a 500.
        if ((err as { code?: string }).code === "P2002") return null;
        throw err;
      }
    },
    (db) => {
      const store = db.stores.find((s) => s.id === data.storeId);
      if (!store || store.licenseCredits <= 0) return "NO_CREDITS";
      const d: StoredDevice = {
        id: nanoid(),
        ...fields,
        fcmToken: null,
        enrollmentCode,
        status: "ACTIVE",
        paidAmount: 0,
        lastSeen: null,
        batteryPercent: null,
        latitude: null,
        longitude: null,
        lockMessage: null,
        createdAt: new Date().toISOString(),
      };
      writeDemoDb({
        ...db,
        stores: db.stores.map((s) => (s.id === store.id ? { ...s, licenseCredits: s.licenseCredits - 1 } : s)),
        devices: [...db.devices, d],
        paymentSchedules: [
          ...db.paymentSchedules,
          ...plan.map((p) => ({
            id: nanoid(), deviceId: d.id, ...p, status: "PENDING" as const, paidAt: null, provider: null, transactionId: null,
          })),
        ],
      });
      return d;
    }
  );
  if (device && device !== "NO_CREDITS") await syncDevice(device);
  return device;
}

/** Agent on the phone binds itself to a store-created device using its enrollment code. */
export async function bindAgentToDevice(data: {
  enrollmentCode: string;
  imei: string;
  fcmToken: string | null;
}): Promise<StoredDevice | "NOT_FOUND" | "IMEI_MISMATCH"> {
  const device = await findDeviceByEnrollmentCode(data.enrollmentCode);
  if (!device) return "NOT_FOUND";
  // iOS never tells an app the IMEI, so the iPhone agent sends "": there the secret code alone is the proof.
  const imeiHidden = device.platform === "IOS" && data.imei === "";
  // A dual-SIM phone may report either of its two IMEIs.
  const matches = data.imei !== "" && (data.imei === device.imei || data.imei === device.imei2);
  if (!matches && !imeiHidden) return "IMEI_MISMATCH";
  return withDb(
    async () =>
      toStoredDevice(
        await prisma.device.update({
          where: { id: device.id },
          data: { fcmToken: data.fcmToken, lastSeen: new Date() },
        })
      ),
    (db) => {
      const idx = db.devices.findIndex((d) => d.id === device.id);
      db.devices[idx] = {
        ...db.devices[idx],
        fcmToken: data.fcmToken,
        lastSeen: new Date().toISOString(),
      };
      writeDemoDb(db);
      return db.devices[idx];
    }
  );
}

export async function updateDeviceHeartbeat(raw: {
  enrollmentCode: string;
  batteryPercent?: number;
  latitude?: number;
  longitude?: number;
  isProtected?: boolean;
}): Promise<StoredDevice | null> {
  // Agent input: battery is an Int column (a fraction would throw), coordinates must be real ones.
  const inRange = (v: number | undefined, max: number) => (v !== undefined && Math.abs(v) <= max ? v : undefined);
  const hasFix = inRange(raw.latitude, 90) !== undefined && inRange(raw.longitude, 180) !== undefined;
  const data = {
    enrollmentCode: raw.enrollmentCode,
    batteryPercent:
      raw.batteryPercent === undefined ? undefined : Math.min(100, Math.max(0, Math.round(raw.batteryPercent))),
    latitude: hasFix ? raw.latitude : undefined,
    longitude: hasFix ? raw.longitude : undefined,
    isProtected: raw.isProtected,
  };
  return withDb(
    async () => {
      const existing = await prisma.device.findUnique({
        where: { enrollmentCode: data.enrollmentCode },
      });
      if (!existing) return null;
      const d = await prisma.device.update({
        where: { id: existing.id },
        data: {
          lastSeen: new Date(),
          batteryPercent: data.batteryPercent,
          latitude: data.latitude,
          longitude: data.longitude,
          isProtected: data.isProtected,
        },
      });
      return toStoredDevice(d);
    },
    (db) => {
      const idx = db.devices.findIndex((d) => d.enrollmentCode === data.enrollmentCode);
      if (idx === -1) return null;
      db.devices[idx] = {
        ...db.devices[idx],
        lastSeen: new Date().toISOString(),
        batteryPercent: data.batteryPercent ?? db.devices[idx].batteryPercent,
        latitude: data.latitude ?? db.devices[idx].latitude,
        longitude: data.longitude ?? db.devices[idx].longitude,
        isProtected: data.isProtected ?? db.devices[idx].isProtected,
      };
      writeDemoDb(db);
      return db.devices[idx];
    }
  );
}

// ─── Command operations ───────────────────────────────────────────────────────

function statusAfterCommand(
  device: Pick<StoredDevice, "status" | "paidAmount" | "totalDebt">,
  command: MdmCommandType
): DeviceStatus {
  if (command === "LOCK") return "LOCKED";
  if (command === "UNLOCK") return device.paidAmount >= device.totalDebt ? "PAID_OFF" : "ACTIVE";
  return device.status;
}

/** Apple lets no store control an iPhone it sold, so only a leftover lock may still be lifted there. */
export function canCommand(platform: DevicePlatform, command: MdmCommandType): boolean {
  return platform !== "IOS" || command === "UNLOCK";
}

export async function issueCommand(data: {
  deviceId: string;
  command: MdmCommandType;
  issuedBy: string;
  lockMessage?: string;
}): Promise<StoredCommandLog | null> {
  const device = await findDeviceById(data.deviceId);
  if (!device) return null;
  if (!canCommand(device.platform, data.command)) return null;
  // A paid-off phone must never be locked (it would also show as overdue in the public registry).
  if (data.command === "LOCK" && device.status === "PAID_OFF") return null;
  // A store whose verification was withdrawn may no longer lock customers' phones (unlock always works).
  if (data.command === "LOCK" && !(await getStoreById(device.storeId))?.isVerified) return null;
  const status = statusAfterCommand(device, data.command);
  const lockMessage = data.command === "LOCK" ? (data.lockMessage ?? null) : null;
  const statusChanges = data.command === "LOCK" || data.command === "UNLOCK";

  const log = await withDb(
    async () => {
      const [, created] = await prisma.$transaction([
        prisma.device.update({
          where: { id: device.id },
          data: statusChanges ? { status, lockMessage } : {},
        }),
        prisma.commandLog.create({
          data: { deviceId: device.id, command: data.command, issuedBy: data.issuedBy },
        }),
      ]);
      return toStoredCommand(created);
    },
    (db) => {
      const idx = db.devices.findIndex((d) => d.id === device.id);
      if (statusChanges) db.devices[idx] = { ...db.devices[idx], status, lockMessage };
      const created: StoredCommandLog = {
        id: nanoid(),
        deviceId: device.id,
        command: data.command,
        issuedBy: data.issuedBy,
        executedAt: null,
        createdAt: new Date().toISOString(),
      };
      db.commandLogs.push(created);
      writeDemoDb(db);
      return created;
    }
  );

  if (statusChanges && status !== device.status) {
    await syncDevice({ ...device, status });
  }
  return log;
}

export async function getPendingCommands(deviceId: string): Promise<StoredCommandLog[]> {
  return withDb(
    async () => {
      const logs = await prisma.commandLog.findMany({
        where: { deviceId, executedAt: null },
        orderBy: { createdAt: "asc" },
      });
      return logs.map(toStoredCommand);
    },
    (db) => db.commandLogs.filter((c) => c.deviceId === deviceId && !c.executedAt)
  );
}

/** Agent acknowledges a command. Scoped to the device so one agent cannot ack another's commands. */
export async function markCommandExecuted(commandId: string, deviceId: string): Promise<boolean> {
  return withDb(
    async () => {
      const res = await prisma.commandLog.updateMany({
        where: { id: commandId, deviceId, executedAt: null },
        data: { executedAt: new Date() },
      });
      return res.count > 0;
    },
    (db) => {
      const idx = db.commandLogs.findIndex(
        (c) => c.id === commandId && c.deviceId === deviceId && !c.executedAt
      );
      if (idx === -1) return false;
      db.commandLogs[idx] = { ...db.commandLogs[idx], executedAt: new Date().toISOString() };
      writeDemoDb(db);
      return true;
    }
  );
}

// ─── Payment operations ───────────────────────────────────────────────────────

/** Payments of one device run one after another, so each sees the installments the last one left open. */
async function lockDevice(tx: Prisma.TransactionClient, deviceId: string): Promise<void> {
  await tx.$executeRaw`SELECT 1 FROM "Device" WHERE "id" = ${deviceId} FOR UPDATE`;
}

export type PaymentResult = {
  /** EXCEEDS_DEBT: another payment covered the debt first, nothing was booked and the gateway must refund. */
  outcome: "APPLIED" | "DUPLICATE" | "DEVICE_NOT_FOUND" | "EXCEEDS_DEBT";
  device: StoredDevice | null;
};

/**
 * Records a gateway payment exactly once per transactionId: spreads it over the open
 * installments (see splitPayment; the rest is an unscheduled payment) and flips the device to
 * PAID_OFF when the debt is fully covered.
 */
export async function markPaymentPaid(data: {
  transactionId: string;
  deviceId: string;
  amount: number;
  provider: string;
}): Promise<PaymentResult> {
  const result = await withDb<PaymentResult>(
    async () =>
      prisma.$transaction(async (tx) => {
        await lockDevice(tx, data.deviceId);
        const device = await tx.device.findUnique({ where: { id: data.deviceId } });
        if (!device) return { outcome: "DEVICE_NOT_FOUND", device: null };
        const dup = await tx.paymentSchedule.findUnique({
          where: { transactionId: data.transactionId },
        });
        if (dup) return { outcome: "DUPLICATE", device: toStoredDevice(device) };
        if (data.amount > device.totalDebt - device.paidAmount) return { outcome: "EXCEEDS_DEBT", device: toStoredDevice(device) };

        const open = { in: ["PENDING", "OVERDUE"] as ("PENDING" | "OVERDUE")[] };
        const schedules = await tx.paymentSchedule.findMany({
          where: { deviceId: device.id, status: open },
          orderBy: { dueDate: "asc" },
        });
        const paid = { status: "PAID" as const, paidAt: new Date(), provider: data.provider };
        // The unique transactionId goes on the first row this payment books: that is what makes it apply once.
        let transactionId: string | null = data.transactionId;
        const takeId = () => {
          const id = transactionId;
          transactionId = null;
          return id;
        };
        const addPaidRow = (dueDate: Date, amount: number) =>
          tx.paymentSchedule.create({ data: { deviceId: device.id, dueDate, amount, ...paid, transactionId: takeId() } });

        const { covered, partial, extra } = splitPayment(schedules, data.amount);
        for (const id of covered) {
          await tx.paymentSchedule.update({ where: { id }, data: { ...paid, transactionId: takeId() } });
        }
        if (partial) {
          // The installment keeps the rest due, the paid part is its own row.
          const row = await tx.paymentSchedule.update({ where: { id: partial.id }, data: { amount: { decrement: partial.amount } } });
          await addPaidRow(row.dueDate, partial.amount);
        }
        if (extra > 0) await addPaidRow(new Date(), extra);
        // Atomic increment: two payments landing together must both count.
        let updated = await tx.device.update({
          where: { id: device.id },
          data: { paidAmount: { increment: data.amount } },
        });
        if (updated.paidAmount >= updated.totalDebt && updated.status !== "PAID_OFF") {
          updated = await tx.device.update({ where: { id: device.id }, data: { status: "PAID_OFF", lockMessage: null } });
        }
        return { outcome: "APPLIED", device: toStoredDevice(updated) };
      }),
    (db) => {
      const di = db.devices.findIndex((d) => d.id === data.deviceId);
      if (di === -1) return { outcome: "DEVICE_NOT_FOUND", device: null };
      if (db.paymentSchedules.some((s) => s.transactionId === data.transactionId)) {
        return { outcome: "DUPLICATE", device: db.devices[di] };
      }
      if (data.amount > db.devices[di].totalDebt - db.devices[di].paidAmount) return { outcome: "EXCEEDS_DEBT", device: db.devices[di] };
      const paid = { status: "PAID" as const, paidAt: new Date().toISOString(), provider: data.provider };
      let transactionId: string | null = data.transactionId;
      const takeId = () => {
        const id = transactionId;
        transactionId = null;
        return id;
      };
      const open = db.paymentSchedules
        .filter((s) => s.deviceId === data.deviceId && s.status !== "PAID")
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
      const addPaidRow = (dueDate: string, amount: number) =>
        db.paymentSchedules.push({ id: nanoid(), deviceId: data.deviceId, dueDate, amount, ...paid, transactionId: takeId() });

      const { covered, partial, extra } = splitPayment(open, data.amount);
      for (const id of covered) {
        const si = db.paymentSchedules.findIndex((s) => s.id === id);
        db.paymentSchedules[si] = { ...db.paymentSchedules[si], ...paid, transactionId: takeId() };
      }
      if (partial) {
        const si = db.paymentSchedules.findIndex((s) => s.id === partial.id);
        const row = db.paymentSchedules[si];
        db.paymentSchedules[si] = { ...row, amount: row.amount - partial.amount };
        addPaidRow(row.dueDate, partial.amount);
      }
      if (extra > 0) addPaidRow(paid.paidAt, extra);
      const device = db.devices[di];
      const paidAmount = device.paidAmount + data.amount;
      db.devices[di] = {
        ...device,
        paidAmount,
        ...(paidAmount >= device.totalDebt ? { status: "PAID_OFF" as const, lockMessage: null } : {}),
      };
      writeDemoDb(db);
      return { outcome: "APPLIED", device: db.devices[di] };
    }
  );

  if (result.outcome === "APPLIED" && result.device?.status === "PAID_OFF") {
    await syncDevice(result.device);
  }
  return result;
}

export type ManualScheduleResult =
  | { outcome: "NOT_FOUND" }
  | { outcome: "GATEWAY_PAID" }
  | {
      outcome: "UPDATED";
      schedule: StoredPaymentSchedule;
      /** Device after the change; status is PAID_OFF once the debt is covered, ACTIVE if a revert reopened it. */
      device: StoredDevice;
      previousDeviceStatus: DeviceStatus;
      /** So'm this call added to (or took back from) the paid sum; 0 when it changed nothing. */
      paidDelta: number;
    };

/** Device status after a manual change moves paidAmount (lock state is left to UNLOCK). */
function statusAfterManualPayment(device: Pick<StoredDevice, "status" | "totalDebt">, paidAmount: number): DeviceStatus {
  if (paidAmount >= device.totalDebt) return "PAID_OFF";
  return device.status === "PAID_OFF" ? "ACTIVE" : device.status;
}

/**
 * Store marks a schedule entry PAID / PENDING / OVERDUE by hand (cash at the counter).
 * Keeps paidAmount in step with the entry in one transaction, so the debt shown and the
 * PAID_OFF switch match the schedule. Gateway payments (Click/Payme) cannot be reverted here:
 * their money is accounted for by the gateway.
 */
export async function setScheduleStatusManually(data: {
  deviceId: string;
  scheduleId: string;
  status: PaymentStatus;
  /** Who took the money at the counter; their pay may depend on it. */
  takenById?: string;
}): Promise<ManualScheduleResult> {
  const paidAmountDelta = (from: PaymentStatus, to: PaymentStatus, amount: number) =>
    (to === "PAID" ? amount : 0) - (from === "PAID" ? amount : 0);
  const isGatewayPaid = (s: { status: string; provider: string | null }) =>
    s.status === "PAID" && s.provider !== null && s.provider !== "MANUAL";

  const result = await withDb<ManualScheduleResult>(
    async () =>
      prisma.$transaction(async (tx) => {
        await lockDevice(tx, data.deviceId);
        const existing = await tx.paymentSchedule.findUnique({ where: { id: data.scheduleId } });
        const device = await tx.device.findUnique({ where: { id: data.deviceId } });
        if (!existing || !device || existing.deviceId !== device.id) return { outcome: "NOT_FOUND" as const };
        if (isGatewayPaid(existing) && data.status !== "PAID") return { outcome: "GATEWAY_PAID" as const };

        const toPaid = data.status === "PAID";
        // Conditional on the status we read: a double click (or two staff) moves the money only once.
        const { count } = await tx.paymentSchedule.updateMany({
          where: { id: existing.id, status: existing.status },
          data: {
            status: data.status,
            paidAt: toPaid ? (existing.paidAt ?? new Date()) : null,
            provider: toPaid ? (existing.provider ?? "MANUAL") : null,
            takenById: existing.status === "PAID" && toPaid ? existing.takenById : toPaid ? (data.takenById ?? null) : null,
          },
        });
        const delta = count === 1 ? paidAmountDelta(existing.status as PaymentStatus, data.status, existing.amount) : 0;
        const row = (await tx.paymentSchedule.findUnique({ where: { id: existing.id } }))!;
        let updated = delta
          ? await tx.device.update({ where: { id: device.id }, data: { paidAmount: { increment: delta } } })
          : device;
        if (updated.paidAmount < 0) updated = await tx.device.update({ where: { id: device.id }, data: { paidAmount: 0 } });
        const status = statusAfterManualPayment(toStoredDevice(updated), updated.paidAmount);
        if (status !== updated.status) {
          updated = await tx.device.update({
            where: { id: device.id },
            data: { status, ...(status === "PAID_OFF" ? { lockMessage: null } : {}) },
          });
        }
        return {
          outcome: "UPDATED" as const,
          schedule: {
            id: row.id,
            deviceId: row.deviceId,
            dueDate: row.dueDate.toISOString(),
            amount: row.amount,
            status: row.status as PaymentStatus,
            paidAt: row.paidAt ? row.paidAt.toISOString() : null,
            provider: row.provider,
            transactionId: row.transactionId,
          },
          device: toStoredDevice(updated),
          previousDeviceStatus: device.status as DeviceStatus,
          paidDelta: delta,
        };
      }),
    (db) => {
      const si = db.paymentSchedules.findIndex((s) => s.id === data.scheduleId && s.deviceId === data.deviceId);
      const di = db.devices.findIndex((d) => d.id === data.deviceId);
      if (si === -1 || di === -1) return { outcome: "NOT_FOUND" };
      const existing = db.paymentSchedules[si];
      if (isGatewayPaid(existing) && data.status !== "PAID") return { outcome: "GATEWAY_PAID" };

      const toPaid = data.status === "PAID";
      const schedule: StoredPaymentSchedule = {
        ...existing,
        status: data.status,
        paidAt: toPaid ? (existing.paidAt ?? new Date().toISOString()) : null,
        provider: toPaid ? (existing.provider ?? "MANUAL") : null,
      };
      const device = db.devices[di];
      const paidAmount = Math.max(0, device.paidAmount + paidAmountDelta(existing.status, data.status, existing.amount));
      const status = statusAfterManualPayment(device, paidAmount);
      const updated: StoredDevice = {
        ...device,
        paidAmount,
        status,
        ...(status === "PAID_OFF" ? { lockMessage: null } : {}),
      };
      db.paymentSchedules[si] = schedule;
      db.devices[di] = updated;
      writeDemoDb(db);
      return { outcome: "UPDATED", schedule, device: updated, previousDeviceStatus: device.status, paidDelta: paidAmountDelta(existing.status, data.status, existing.amount) };
    }
  );

  if (result.outcome === "UPDATED" && result.device.status !== result.previousDeviceStatus) {
    await syncDevice(result.device);
  }
  return result;
}

// ─── Gateway transactions (Payme) ─────────────────────────────────────────────

function toStoredGatewayTx(t: {
  id: string;
  provider: string;
  deviceId: string;
  amount: number;
  state: number;
  reason: number | null;
  paymeTime: Date | null;
  createTime: Date;
  performTime: Date | null;
  cancelTime: Date | null;
}): StoredGatewayTx {
  return {
    ...t,
    state: t.state as StoredGatewayTx["state"],
    paymeTime: t.paymeTime?.toISOString() ?? null,
    createTime: t.createTime.toISOString(),
    performTime: t.performTime?.toISOString() ?? null,
    cancelTime: t.cancelTime?.toISOString() ?? null,
  };
}

export async function getGatewayTx(id: string): Promise<StoredGatewayTx | null> {
  return withDb(
    async () => {
      const t = await prisma.gatewayTransaction.findUnique({ where: { id } });
      return t ? toStoredGatewayTx(t) : null;
    },
    (db) => (db.gatewayTransactions ?? []).find((t) => t.id === id) ?? null
  );
}

/** Creates the transaction; one already there is returned untouched, so a late duplicate Create can't reopen a paid one. */
export async function saveGatewayTx(tx: StoredGatewayTx): Promise<StoredGatewayTx> {
  const row = {
    ...tx,
    paymeTime: tx.paymeTime ? new Date(tx.paymeTime) : null,
    createTime: new Date(tx.createTime),
    performTime: tx.performTime ? new Date(tx.performTime) : null,
    cancelTime: tx.cancelTime ? new Date(tx.cancelTime) : null,
  };
  return withDb(
    async () =>
      toStoredGatewayTx(
        await prisma.gatewayTransaction.upsert({ where: { id: tx.id }, create: row, update: {} })
      ),
    (db) => {
      const list = db.gatewayTransactions ?? [];
      const saved = list.find((t) => t.id === tx.id);
      if (saved) return saved;
      db.gatewayTransactions = [...list, tx];
      writeDemoDb(db);
      return tx;
    }
  );
}

/** Gateway transactions of [from, to] (ms, by Payme's own time), oldest first, with the device IMEI (Payme GetStatement). */
export async function listGatewayTxs(
  provider: string,
  from: number,
  to: number,
  /** Set for a store's own merchant: its statement must not list other stores' payments. */
  storeId?: string
): Promise<Array<StoredGatewayTx & { imei: string | null }>> {
  return withDb(
    async () => {
      const rows = await prisma.gatewayTransaction.findMany({
        where: {
          provider,
          OR: [
            { paymeTime: { gte: new Date(from), lte: new Date(to) } },
            { paymeTime: null, createTime: { gte: new Date(from), lte: new Date(to) } },
          ],
          ...(storeId ? { deviceId: { in: (await prisma.device.findMany({ where: { storeId }, select: { id: true } })).map((d) => d.id) } } : {}),
        },
        orderBy: { createTime: "asc" },
        take: 1000,
      });
      const devices = await prisma.device.findMany({
        where: { id: { in: [...new Set(rows.map((r) => r.deviceId))] } },
        select: { id: true, imei: true },
      });
      const imeiOf = new Map(devices.map((d) => [d.id, d.imei]));
      return rows.map((r) => ({ ...toStoredGatewayTx(r), imei: imeiOf.get(r.deviceId) ?? null }));
    },
    (db) =>
      (db.gatewayTransactions ?? [])
        .filter((t) => t.provider === provider && Date.parse(t.paymeTime ?? t.createTime) >= from && Date.parse(t.paymeTime ?? t.createTime) <= to)
        .map((t) => ({ ...t, device: db.devices.find((d) => d.id === t.deviceId) }))
        .filter((t) => !storeId || t.device?.storeId === storeId)
        .map(({ device, ...t }) => ({ ...t, imei: device?.imei ?? null }))
  );
}

/**
 * Moves a gateway transaction out of `fromState` only if it is still there, so a concurrent
 * Perform and Cancel can't both win. Returns the updated row, or null when another call moved it first.
 */
export async function transitionGatewayTx(
  id: string,
  fromState: number,
  change: Pick<StoredGatewayTx, "state"> & Partial<Pick<StoredGatewayTx, "reason" | "performTime" | "cancelTime">>
): Promise<StoredGatewayTx | null> {
  const data = {
    state: change.state,
    ...(change.reason !== undefined ? { reason: change.reason } : {}),
    ...(change.performTime !== undefined ? { performTime: change.performTime ? new Date(change.performTime) : null } : {}),
    ...(change.cancelTime !== undefined ? { cancelTime: change.cancelTime ? new Date(change.cancelTime) : null } : {}),
  };
  return withDb(
    async () => {
      const { count } = await prisma.gatewayTransaction.updateMany({ where: { id, state: fromState }, data });
      if (count !== 1) return null;
      const row = await prisma.gatewayTransaction.findUnique({ where: { id } });
      return row ? toStoredGatewayTx(row) : null;
    },
    (db) => {
      const list = db.gatewayTransactions ?? [];
      const idx = list.findIndex((t) => t.id === id && t.state === fromState);
      if (idx < 0) return null;
      list[idx] = { ...list[idx], ...change };
      db.gatewayTransactions = list;
      writeDemoDb(db);
      return list[idx];
    }
  );
}

// ─── Super Admin operations ───────────────────────────────────────────────────

export async function getAdminOverview(): Promise<{
  totalStores: number;
  verifiedStores: number;
  totalDevices: number;
  lockedDevices: number;
  activeDevices: number;
  stores: StoredStore[];
}> {
  return withDb(
    async () => {
      const [stores, totalDevices, lockedDevices, activeDevices] = await Promise.all([
        prisma.store.findMany({ orderBy: { createdAt: "desc" } }),
        prisma.device.count(),
        prisma.device.count({ where: { status: "LOCKED" } }),
        prisma.device.count({ where: { status: "ACTIVE" } }),
      ]);
      return {
        totalStores: stores.length,
        verifiedStores: stores.filter((s) => s.isVerified).length,
        totalDevices,
        lockedDevices,
        activeDevices,
        stores: stores.map(toStoredStore),
      };
    },
    (db) => ({
      totalStores: db.stores.length,
      verifiedStores: db.stores.filter((s) => s.isVerified).length,
      totalDevices: db.devices.length,
      lockedDevices: db.devices.filter((d) => d.status === "LOCKED").length,
      activeDevices: db.devices.filter((d) => d.status === "ACTIVE").length,
      stores: db.stores,
    })
  );
}

export async function updateStore(
  storeId: string,
  patch: { licenseCredits?: number; isVerified?: boolean; autoLockDays?: number | null; autoNotices?: boolean; lastReportDay?: string; lastPromiseDay?: string }
): Promise<StoredStore | null> {
  return withDb(
    async () => {
      const exists = await prisma.store.findUnique({ where: { id: storeId } });
      if (!exists) return null;
      return toStoredStore(await prisma.store.update({ where: { id: storeId }, data: patch }));
    },
    (db) => {
      const idx = db.stores.findIndex((s) => s.id === storeId);
      if (idx === -1) return null;
      db.stores[idx] = { ...db.stores[idx], ...patch };
      writeDemoDb(db);
      return db.stores[idx];
    }
  );
}

export type CreateStoreResult =
  | { ok: true; store: StoredStore; email: string; userId: string }
  | { ok: false; code: "EMAIL_TAKEN" };

/**
 * Creates a store and its STORE_ADMIN login in one step; the email must be unused.
 * Stores the super admin adds are verified at once; self-registered ones wait for verification.
 */
export async function createStoreWithAdmin(
  input: NewStoreInput,
  { isVerified = true }: { isVerified?: boolean } = {}
): Promise<CreateStoreResult> {
  const passwordHash = await bcrypt.hash(input.password, 10);
  const storeData = {
    name: input.name,
    ownerName: input.ownerName,
    phone: input.phone,
    city: input.city,
    licenseCredits: input.licenseCredits,
    isVerified,
  };
  return withDb<CreateStoreResult>(
    async () => {
      if (await prisma.user.findUnique({ where: { email: input.email } })) return { ok: false, code: "EMAIL_TAKEN" };
      try {
        const { store, userId } = await prisma.$transaction(async (tx) => {
          const s = await tx.store.create({ data: storeData });
          const u = await tx.user.create({ data: { email: input.email, passwordHash, role: "STORE_ADMIN", storeId: s.id } });
          return { store: s, userId: u.id };
        });
        return { ok: true, store: toStoredStore(store), email: input.email, userId };
      } catch (err) {
        // Two admins submitting the same email at once: the unique index catches the second one.
        if ((err as { code?: string }).code === "P2002") return { ok: false, code: "EMAIL_TAKEN" };
        throw err;
      }
    },
    (db) => {
      if (db.users.some((u) => u.email.toLowerCase() === input.email)) return { ok: false, code: "EMAIL_TAKEN" };
      const now = new Date().toISOString();
      const store: StoredStore = { id: nanoid(), ...storeData, createdAt: now };
      const user: StoredUser = { id: nanoid(), email: input.email, passwordHash, role: "STORE_ADMIN", storeId: store.id, createdAt: now };
      writeDemoDb({ ...db, stores: [store, ...db.stores], users: [...db.users, user] });
      return { ok: true, store, email: input.email, userId: user.id };
    }
  );
}

// ─── Type converters (Prisma → Stored) ───────────────────────────────────────

export function toStoredStore(s: {
  id: string;
  name: string;
  ownerName: string;
  phone: string;
  city: string;
  licenseCredits: number;
  isVerified: boolean;
  autoLockDays: number | null;
  autoNotices: boolean;
  lastReportDay: string | null;
  lastPromiseDay: string | null;
  createdAt: Date;
}): StoredStore {
  return {
    id: s.id,
    name: s.name,
    ownerName: s.ownerName,
    phone: s.phone,
    city: s.city,
    licenseCredits: s.licenseCredits,
    isVerified: s.isVerified,
    autoLockDays: s.autoLockDays,
    autoNotices: s.autoNotices,
    lastReportDay: s.lastReportDay,
    lastPromiseDay: s.lastPromiseDay,
    createdAt: s.createdAt.toISOString(),
  };
}

export function toStoredDevice(d: {
  id: string;
  imei: string;
  serialNumber: string;
  model: string;
  platform: string;
  fcmToken: string | null;
  enrollmentCode: string;
  customerName: string;
  customerPhone: string;
  status: string;
  totalDebt: number;
  paidAmount: number;
  downPayment?: number;
  lastSeen: Date | null;
  batteryPercent: number | null;
  latitude: number | null;
  longitude: number | null;
  lockMessage: string | null;
  isProtected?: boolean | null;
  imei2?: string | null;
  registrySynced?: boolean;
  storeId: string;
  createdAt: Date;
}): StoredDevice {
  return {
    id: d.id,
    imei: d.imei,
    imei2: d.imei2 ?? null,
    registrySynced: d.registrySynced ?? true,
    serialNumber: d.serialNumber,
    model: d.model,
    platform: d.platform as DevicePlatform,
    fcmToken: d.fcmToken,
    enrollmentCode: d.enrollmentCode,
    customerName: d.customerName,
    customerPhone: d.customerPhone,
    status: d.status as DeviceStatus,
    totalDebt: d.totalDebt,
    paidAmount: d.paidAmount,
    downPayment: d.downPayment ?? 0,
    lastSeen: d.lastSeen ? d.lastSeen.toISOString() : null,
    batteryPercent: d.batteryPercent,
    latitude: d.latitude,
    longitude: d.longitude,
    lockMessage: d.lockMessage,
    isProtected: d.isProtected ?? null,
    storeId: d.storeId,
    createdAt: d.createdAt.toISOString(),
  };
}

export function toStoredSchedule(s: {
  id: string;
  deviceId: string;
  dueDate: Date;
  amount: number;
  status: string;
  paidAt: Date | null;
  provider: string | null;
  transactionId: string | null;
  remindedStage?: string | null;
}): StoredPaymentSchedule {
  return {
    id: s.id,
    deviceId: s.deviceId,
    dueDate: s.dueDate.toISOString(),
    amount: s.amount,
    status: s.status as PaymentStatus,
    paidAt: s.paidAt ? s.paidAt.toISOString() : null,
    provider: s.provider,
    transactionId: s.transactionId,
    remindedStage: s.remindedStage ?? null,
  };
}

export function toStoredCommand(c: {
  id: string;
  deviceId: string;
  command: string;
  issuedBy: string;
  executedAt: Date | null;
  createdAt: Date;
}): StoredCommandLog {
  return {
    id: c.id,
    deviceId: c.deviceId,
    command: c.command as MdmCommandType,
    issuedBy: c.issuedBy,
    executedAt: c.executedAt ? c.executedAt.toISOString() : null,
    createdAt: c.createdAt.toISOString(),
  };
}
