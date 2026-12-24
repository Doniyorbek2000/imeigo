import type { StoredOwnedPhone } from "./owner";
import type { StoredOtp } from "./otp";
import type { StoredBanner } from "./banners";
import type { StoredFoundReport } from "./found";
import type { StoredWalletTxn } from "./wallet";
import type { StoredWalletPaymeTx } from "./wallet-payme";
import type { StoredWalletClickTx } from "./wallet-click";
import type { StoredWalletAppleTx } from "./wallet-apple";
import type { StoredAppRelease } from "./app-release";
import type { StoredPhoneTransfer } from "./transfer";
import type { StoredLostTicket } from "./lost-ticket";
import type { StoredPromoCode, StoredPromoRedemption } from "./promo-code";
import crypto from "crypto";
import { tashkentDayStart } from "./tashkent-time";
import fs from "fs";
import net from "net";
import path from "path";
import bcrypt from "bcryptjs";
import { prisma } from "./prisma";
import {
  SEED_USERS,
  SEED_PARTNER_STORES,
  SEED_IMEI_RECORDS,
  SAMPLE_CLEAN_TEST_IMEIS,
  SeedImeiStatus,
  SeedModerationStatus,
  SeedUserRole,
} from "./seed-data";

export interface StoredUser {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  ownerEmail?: string | null;
  passwordHash: string;
  role: SeedUserRole;
  telegramChatId?: string | null;
  telegramLinkToken?: string | null;
  walletBalance?: number;
  createdAt: string;
}

export interface StoredPartnerStore {
  id: string;
  userId: string;
  storeName: string;
  legalName: string | null;
  city: string;
  address: string | null;
  phone: string;
  taxId?: string | null;
  telegramChatId?: string | null;
  telegramLinkToken?: string | null;
  verified: boolean;
  verifiedAt: string | null;
  createdAt: string;
}

export interface StoredImeiRecord {
  id: string;
  imei: string;
  imei2?: string | null;
  serialNumber?: string | null;
  tac: string;
  brand: string | null;
  model: string | null;
  status: SeedImeiStatus;
  moderationStatus: SeedModerationStatus;
  sourceType: string;
  storeName: string | null;
  contactInfo: string | null;
  description: string | null;
  proofUrl: string | null;
  contractNumber: string | null;
  reportedDate: string;
  paidOffAt: string | null;
  createdAt: string;
  partnerStoreId: string | null;
  submittedById: string | null;
  externalRef?: string | null;
}

/** Lowercase hex SHA-256 of the digits-only IMEI (Zero-PII lookup key). */
export function hashImeiSha256(imei: string): string {
  return crypto.createHash("sha256").update(imei.replace(/\D/g, "")).digest("hex");
}

export interface StoredCheckLog {
  id: string;
  imei: string;
  tac: string | null;
  luhnValid: boolean;
  resultStatus: string;
  channel: "WEB" | "TELEGRAM" | "PARTNER_API";
  telegramUser: string | null;
  imeiRecordId: string | null;
  createdAt: string;
}

export interface StoredDispute {
  id: string;
  imei: string;
  imeiRecordId: string | null;
  phone: string;
  message: string;
  status: "OPEN" | "RESOLVED";
  createdAt: string;
  resolvedAt: string | null;
}

export interface DemoDbShape {
  users: StoredUser[];
  partnerStores: StoredPartnerStore[];
  imeiRecords: StoredImeiRecord[];
  checkLogs: StoredCheckLog[];
  disputes?: StoredDispute[];
  ownedPhones?: StoredOwnedPhone[];
  otps?: StoredOtp[];
  foundReports?: StoredFoundReport[];
  banners?: StoredBanner[];
  walletTxns?: StoredWalletTxn[];
  walletPaymeTxs?: StoredWalletPaymeTx[];
  walletClickTxs?: StoredWalletClickTx[];
  walletAppleTxs?: StoredWalletAppleTx[];
  appReleases?: StoredAppRelease[];
  phoneTransfers?: StoredPhoneTransfer[];
  lostTickets?: StoredLostTicket[];
  promos?: Partial<Record<"USER" | "PARTNER", number>>;
  promoCodes?: StoredPromoCode[];
  promoRedemptions?: StoredPromoRedemption[];
}

/** True when the record covers this IMEI in either SIM slot. */
export function recordMatchesImei(r: StoredImeiRecord, imei: string): boolean {
  return r.imei === imei || r.imei2 === imei;
}

// Tests point DEMO_DB_PATH at a throwaway file so they never touch the developer's demo data.
const DEMO_DB_PATH = process.env.DEMO_DB_PATH || path.join(process.cwd(), ".local-demo-db.json");

function isFallbackAllowed(): boolean {
  if (process.env.ENABLE_DEMO_FALLBACK === "false") return false;
  return process.env.ENABLE_DEMO_FALLBACK === "true" || process.env.NODE_ENV !== "production";
}

function createInitialDemoDb(): DemoDbShape {
  const now = new Date().toISOString();
  const users: StoredUser[] = SEED_USERS.map((u) => ({
    id: u.id,
    email: u.email,
    name: u.name,
    phone: u.phone,
    passwordHash: bcrypt.hashSync(u.passwordPlain, 8),
    role: u.role,
    createdAt: now,
  }));

  const partnerStores: StoredPartnerStore[] = SEED_PARTNER_STORES.map((s) => ({
    ...s,
    createdAt: s.verifiedAt ?? now,
  }));

  const imeiRecords: StoredImeiRecord[] = SEED_IMEI_RECORDS.map((r) => ({
    ...r,
    createdAt: r.reportedDate,
  }));

  const checkLogs: StoredCheckLog[] = [
    {
      id: "log_seed_1",
      imei: SEED_IMEI_RECORDS[0].imei,
      tac: SEED_IMEI_RECORDS[0].tac,
      luhnValid: true,
      resultStatus: "INSTALLMENT",
      channel: "WEB",
      telegramUser: null,
      imeiRecordId: SEED_IMEI_RECORDS[0].id,
      createdAt: now,
    },
    {
      id: "log_seed_2",
      imei: SEED_IMEI_RECORDS[4].imei,
      tac: SEED_IMEI_RECORDS[4].tac,
      luhnValid: true,
      resultStatus: "STOLEN",
      channel: "TELEGRAM",
      telegramUser: "@tashkent_buyer",
      imeiRecordId: SEED_IMEI_RECORDS[4].id,
      createdAt: now,
    },
    {
      id: "log_seed_3",
      imei: SAMPLE_CLEAN_TEST_IMEIS[0],
      tac: SAMPLE_CLEAN_TEST_IMEIS[0].slice(0, 8),
      luhnValid: true,
      resultStatus: "CLEAN",
      channel: "WEB",
      telegramUser: null,
      imeiRecordId: null,
      createdAt: now,
    },
  ];

  return { users, partnerStores, imeiRecords, checkLogs };
}

function readDemoDb(): DemoDbShape {
  if (!fs.existsSync(DEMO_DB_PATH)) {
    const initial = createInitialDemoDb();
    fs.writeFileSync(DEMO_DB_PATH, JSON.stringify(initial, null, 2), "utf-8");
    return initial;
  }
  const raw = fs.readFileSync(DEMO_DB_PATH, "utf-8");
  return JSON.parse(raw) as DemoDbShape;
}

function writeDemoDb(db: DemoDbShape): void {
  fs.writeFileSync(DEMO_DB_PATH, JSON.stringify(db, null, 2), "utf-8");
}

export function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

let lastReachableCheck = 0;
let lastReachableValue = true;

async function isPostgresReachable(): Promise<boolean> {
  const now = Date.now();
  if (now - lastReachableCheck < 15_000) {
    return lastReachableValue;
  }

  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    lastReachableCheck = now;
    lastReachableValue = false;
    return false;
  }

  let host = "localhost";
  let port = 5432;
  try {
    const parsed = new URL(dbUrl);
    host = parsed.hostname || "localhost";
    port = parsed.port ? Number(parsed.port) : 5432;
  } catch {
    // Default localhost:5432
  }

  const reachable = await new Promise<boolean>((resolve) => {
    const socket = net.createConnection({ host, port });
    const done = (ok: boolean) => {
      socket.removeAllListeners();
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(250);
    socket.once("connect", () => done(true));
    socket.once("timeout", () => done(false));
    socket.once("error", () => done(false));
  });

  lastReachableCheck = now;
  lastReachableValue = reachable;
  return reachable;
}

/** The user's current password hash, or null once the account is gone: every session is checked against it. */
export async function getUserPasswordHash(userId: string): Promise<string | null> {
  const { data } = await withDb(
    async () => (await prisma.user.findUnique({ where: { id: userId }, select: { passwordHash: true } }))?.passwordHash ?? null,
    (db) => ({ result: db.users.find((u) => u.id === userId)?.passwordHash ?? null })
  );
  return data;
}

export async function withDb<T>(
  prismaFn: () => Promise<T>,
  demoFn: (db: DemoDbShape) => { result: T; dirty?: boolean }
): Promise<{ data: T; backend: "postgresql" | "demo" }> {
  if (isFallbackAllowed()) {
    const reachable = await isPostgresReachable();
    if (!reachable) {
      const db = readDemoDb();
      const { result, dirty } = demoFn(db);
      if (dirty) {
        writeDemoDb(db);
      }
      return { data: result, backend: "demo" };
    }
  }

  try {
    const data = await prismaFn();
    return { data, backend: "postgresql" };
  } catch (err) {
    if (!isFallbackAllowed()) {
      throw err;
    }
    lastReachableCheck = Date.now();
    lastReachableValue = false;
    const db = readDemoDb();
    const { result, dirty } = demoFn(db);
    if (dirty) {
      writeDemoDb(db);
    }
    return { data: result, backend: "demo" };
  }
}

function toStoredPartnerStore(s: {
  id: string;
  userId: string;
  storeName: string;
  legalName: string | null;
  city: string;
  address: string | null;
  phone: string;
  taxId?: string | null;
  telegramChatId?: string | null;
  verified: boolean;
  verifiedAt: Date | null;
  createdAt: Date;
}): StoredPartnerStore {
  return {
    id: s.id,
    userId: s.userId,
    storeName: s.storeName,
    legalName: s.legalName,
    city: s.city,
    address: s.address,
    phone: s.phone,
    taxId: s.taxId ?? null,
    telegramChatId: s.telegramChatId ?? null,
    verified: s.verified,
    verifiedAt: s.verifiedAt?.toISOString() ?? null,
    createdAt: s.createdAt.toISOString(),
  };
}

function toStoredImeiRecord(r: {
  id: string;
  imei: string;
  imei2?: string | null;
  serialNumber?: string | null;
  tac: string;
  brand: string | null;
  model: string | null;
  status: string;
  moderationStatus: string;
  sourceType: string;
  storeName: string | null;
  contactInfo: string | null;
  description: string | null;
  proofUrl: string | null;
  contractNumber: string | null;
  reportedDate: Date;
  paidOffAt: Date | null;
  createdAt: Date;
  partnerStoreId: string | null;
  submittedById: string | null;
  externalRef?: string | null;
}): StoredImeiRecord {
  return {
    id: r.id,
    imei: r.imei,
    imei2: r.imei2 ?? null,
    serialNumber: r.serialNumber ?? null,
    tac: r.tac,
    brand: r.brand,
    model: r.model,
    status: r.status as SeedImeiStatus,
    moderationStatus: r.moderationStatus as SeedModerationStatus,
    sourceType: r.sourceType,
    storeName: r.storeName,
    contactInfo: r.contactInfo,
    description: r.description,
    proofUrl: r.proofUrl,
    contractNumber: r.contractNumber,
    reportedDate: r.reportedDate.toISOString(),
    paidOffAt: r.paidOffAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
    partnerStoreId: r.partnerStoreId,
    submittedById: r.submittedById,
    externalRef: r.externalRef ?? null,
  };
}

export async function findActiveApprovedRecordsByImei(imei: string) {
  return withDb(
    async () => {
      const rows = await prisma.imeiRecord.findMany({
        where: {
          OR: [{ imei }, { imei2: imei }],
          moderationStatus: "APPROVED",
        },
        include: { partnerStore: true },
        orderBy: { reportedDate: "desc" },
      });
      return rows.map((r) => ({
        id: r.id,
        imei: r.imei,
        imei2: r.imei2,
        serialNumber: r.serialNumber,
        tac: r.tac,
        brand: r.brand,
        model: r.model,
        status: r.status as SeedImeiStatus,
        moderationStatus: r.moderationStatus as SeedModerationStatus,
        sourceType: r.sourceType,
        storeName: r.partnerStore?.storeName ?? r.storeName,
        contactInfo: r.partnerStore?.phone ?? r.contactInfo,
        description: r.description,
        proofUrl: r.proofUrl,
        contractNumber: r.contractNumber,
        reportedDate: r.reportedDate.toISOString(),
        paidOffAt: r.paidOffAt ? r.paidOffAt.toISOString() : null,
        createdAt: r.createdAt.toISOString(),
        partnerStoreId: r.partnerStoreId,
        submittedById: r.submittedById,
      }));
    },
    (db) => {
      const rows = db.imeiRecords
        .filter((r) => recordMatchesImei(r, imei) && r.moderationStatus === "APPROVED")
        .sort((a, b) => b.reportedDate.localeCompare(a.reportedDate))
        .map((r) => {
          const store = r.partnerStoreId
            ? db.partnerStores.find((s) => s.id === r.partnerStoreId)
            : null;
          return {
            ...r,
            imei2: r.imei2 ?? null,
            serialNumber: r.serialNumber ?? null,
            storeName: store?.storeName ?? r.storeName,
            contactInfo: store?.phone ?? r.contactInfo,
          };
        });
      return { result: rows };
    }
  );
}

export async function logImeiCheck(input: {
  imei: string;
  tac: string | null;
  luhnValid: boolean;
  resultStatus: string;
  channel: "WEB" | "TELEGRAM" | "PARTNER_API";
  telegramUser?: string | null;
  imeiRecordId?: string | null;
}) {
  // Invalid input is logged as typed, so cap it.
  const imei = input.imei.slice(0, 32);
  // A failed log write must never hide a theft flag from the buyer: log it and answer anyway.
  return withDb(
    async () => {
      await prisma.checkLog.create({
        data: {
          imei,
          tac: input.tac,
          luhnValid: input.luhnValid,
          resultStatus: input.resultStatus,
          channel: input.channel,
          telegramUser: input.telegramUser ?? null,
          imeiRecordId: input.imeiRecordId ?? null,
        },
      });
      return true;
    },
    (db) => {
      db.checkLogs.push({
        id: makeId("log"),
        imei,
        tac: input.tac,
        luhnValid: input.luhnValid,
        resultStatus: input.resultStatus,
        channel: input.channel,
        telegramUser: input.telegramUser ?? null,
        imeiRecordId: input.imeiRecordId ?? null,
        createdAt: new Date().toISOString(),
      });
      return { result: true, dirty: true };
    }
  ).catch((err) => {
    console.error("[checkLog] write failed", err);
    return { data: false, backend: "postgresql" as const };
  });
}

/** True when this store already has an open (not paid off, not rejected) record on any of these IMEIs. */
export async function hasOpenStoreRecord(partnerStoreId: string, imeis: string[]): Promise<boolean> {
  const { data } = await withDb<boolean>(
    async () =>
      (await prisma.imeiRecord.count({
        where: {
          partnerStoreId,
          moderationStatus: { not: "REJECTED" },
          status: { notIn: ["PAID_OFF", "CLEAN"] },
          OR: [{ imei: { in: imeis } }, { imei2: { in: imeis } }],
        },
      })) > 0,
    (db) => ({
      result: db.imeiRecords.some(
        (r) =>
          r.partnerStoreId === partnerStoreId &&
          r.moderationStatus !== "REJECTED" &&
          r.status !== "PAID_OFF" &&
          r.status !== "CLEAN" &&
          (imeis.includes(r.imei) || (r.imei2 != null && imeis.includes(r.imei2)))
      ),
    })
  );
  return data;
}

export async function createImeiReport(input: {
  imei: string;
  imei2?: string | null;
  serialNumber?: string | null;
  tac: string;
  brand: string;
  model: string;
  status: SeedImeiStatus;
  moderationStatus: SeedModerationStatus;
  sourceType: "PARTNER" | "COMMUNITY";
  storeName: string | null;
  contactInfo: string | null;
  description: string | null;
  proofUrl: string | null;
  contractNumber: string | null;
  partnerStoreId?: string | null;
  submittedById?: string | null;
}) {
  return withDb(
    async () => {
      const created = await prisma.imeiRecord.create({
        data: {
          imei: input.imei,
          imeiSha256: hashImeiSha256(input.imei),
          imei2: input.imei2 ?? null,
          imei2Sha256: input.imei2 ? hashImeiSha256(input.imei2) : null,
          serialNumber: input.serialNumber ?? null,
          tac: input.tac,
          brand: input.brand,
          model: input.model,
          status: input.status,
          moderationStatus: input.moderationStatus,
          sourceType: input.sourceType,
          storeName: input.storeName,
          contactInfo: input.contactInfo,
          description: input.description,
          proofUrl: input.proofUrl,
          contractNumber: input.contractNumber,
          partnerStoreId: input.partnerStoreId ?? null,
          submittedById: input.submittedById ?? null,
        },
      });
      return toStoredImeiRecord(created);
    },
    (db) => {
      const now = new Date().toISOString();
      const record: StoredImeiRecord = {
        id: makeId("rec"),
        imei: input.imei,
        imei2: input.imei2 ?? null,
        serialNumber: input.serialNumber ?? null,
        tac: input.tac,
        brand: input.brand,
        model: input.model,
        status: input.status,
        moderationStatus: input.moderationStatus,
        sourceType: input.sourceType,
        storeName: input.storeName,
        contactInfo: input.contactInfo,
        description: input.description,
        proofUrl: input.proofUrl,
        contractNumber: input.contractNumber,
        reportedDate: now,
        paidOffAt: null,
        createdAt: now,
        partnerStoreId: input.partnerStoreId ?? null,
        submittedById: input.submittedById ?? null,
      };
      db.imeiRecords.unshift(record);
      return { result: record, dirty: true };
    }
  );
}

/** Resolves a Zero-PII hash to the IMEI of an approved record, or null. */
export async function findApprovedImeiByHash(imeiSha256: string) {
  return withDb(
    async () => {
      const row = await prisma.imeiRecord.findFirst({
        where: {
          OR: [{ imeiSha256 }, { imei2Sha256: imeiSha256 }],
          moderationStatus: "APPROVED",
        },
        select: { imei: true },
      });
      return row?.imei ?? null;
    },
    (db) => {
      const rec = db.imeiRecords.find(
        (r) =>
          r.moderationStatus === "APPROVED" &&
          (hashImeiSha256(r.imei) === imeiSha256 ||
            (r.imei2 != null && hashImeiSha256(r.imei2) === imeiSha256))
      );
      return { result: rec?.imei ?? null };
    }
  );
}

/** Resolves a normalized serial number to the IMEI of its newest approved record, or null. */
export async function findApprovedImeiBySerial(serialNumber: string) {
  return withDb(
    async () => {
      const row = await prisma.imeiRecord.findFirst({
        where: { serialNumber, moderationStatus: "APPROVED" },
        orderBy: { reportedDate: "desc" },
        select: { imei: true },
      });
      return row?.imei ?? null;
    },
    (db) => {
      const rec = db.imeiRecords
        .filter((r) => r.serialNumber === serialNumber && r.moderationStatus === "APPROVED")
        .sort((a, b) => b.reportedDate.localeCompare(a.reportedDate))[0];
      return { result: rec?.imei ?? null };
    }
  );
}

/**
 * Trusted integration (e.g. NasiyaGuard MDM) creates or updates its record for a device.
 * Keyed by externalRef so status changes update the same row instead of piling up.
 */
export async function upsertExternalRecord(input: {
  externalRef: string;
  imei: string;
  imei2?: string | null;
  serialNumber?: string | null;
  tac: string;
  brand: string;
  model: string;
  status: Extract<SeedImeiStatus, "INSTALLMENT" | "MDM_LOCKED" | "PAID_OFF">;
  storeName: string;
  contactInfo: string | null;
  description: string;
}) {
  const paidOffAt = input.status === "PAID_OFF" ? new Date() : null;
  const imei2 = input.imei2 ?? null;
  return withDb(
    async () => {
      const data = {
        imei: input.imei,
        imeiSha256: hashImeiSha256(input.imei),
        imei2,
        imei2Sha256: imei2 ? hashImeiSha256(imei2) : null,
        serialNumber: input.serialNumber ?? null,
        tac: input.tac,
        brand: input.brand,
        model: input.model,
        status: input.status,
        moderationStatus: "APPROVED" as const,
        sourceType: "MDM",
        storeName: input.storeName,
        contactInfo: input.contactInfo,
        description: input.description,
        paidOffAt,
      };
      const row = await prisma.imeiRecord.upsert({
        where: { externalRef: input.externalRef },
        create: { ...data, externalRef: input.externalRef },
        update: data,
      });
      return toStoredImeiRecord(row);
    },
    (db) => {
      const now = new Date().toISOString();
      const idx = db.imeiRecords.findIndex((r) => r.externalRef === input.externalRef);
      const base: StoredImeiRecord =
        idx >= 0
          ? db.imeiRecords[idx]
          : {
              id: makeId("rec"),
              imei: input.imei,
              tac: input.tac,
              brand: null,
              model: null,
              status: input.status,
              moderationStatus: "APPROVED",
              sourceType: "MDM",
              storeName: null,
              contactInfo: null,
              description: null,
              proofUrl: null,
              contractNumber: null,
              reportedDate: now,
              paidOffAt: null,
              createdAt: now,
              partnerStoreId: null,
              submittedById: null,
              externalRef: input.externalRef,
            };
      const record: StoredImeiRecord = {
        ...base,
        imei: input.imei,
        imei2,
        serialNumber: input.serialNumber ?? null,
        tac: input.tac,
        brand: input.brand,
        model: input.model,
        status: input.status,
        moderationStatus: "APPROVED",
        storeName: input.storeName,
        contactInfo: input.contactInfo,
        description: input.description,
        paidOffAt: paidOffAt?.toISOString() ?? null,
      };
      if (idx >= 0) db.imeiRecords[idx] = record;
      else db.imeiRecords.unshift(record);
      return { result: record, dirty: true };
    }
  );
}

/**
 * Trusted integration withdraws its record (e.g. the store deleted the device in MDM).
 * Marked REJECTED rather than deleted: hidden from every public lookup, kept for disputes and audit.
 * Returns false when no record has that externalRef.
 */
export async function withdrawExternalRecord(externalRef: string) {
  return withDb(
    async () => {
      const { count } = await prisma.imeiRecord.updateMany({
        where: { externalRef },
        data: { moderationStatus: "REJECTED" },
      });
      return count > 0;
    },
    (db) => {
      const idx = db.imeiRecords.findIndex((r) => r.externalRef === externalRef);
      if (idx < 0) return { result: false };
      db.imeiRecords[idx] = { ...db.imeiRecords[idx], moderationStatus: "REJECTED" };
      return { result: true, dirty: true };
    }
  );
}

// Hash of a random secret nobody knows: an unknown email still pays one bcrypt compare, so timing doesn't reveal accounts.
const NO_USER_HASH = "$2a$10$s2568.nFnAifsTra.r0jreoGzGYKdQ4k79PYzY622VdaPeoX9N8aC";

export async function authenticateUser(email: string, password: string) {
  const normalizedEmail = email.trim().toLowerCase();
  return withDb(
    async () => {
      const user = await prisma.user.findUnique({
        where: { email: normalizedEmail },
        include: { partnerStore: true },
      });
      if (!user) {
        await bcrypt.compare(password, NO_USER_HASH);
        return null;
      }
      const valid = await bcrypt.compare(password, user.passwordHash);
      if (!valid) return null;
      return {
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          phone: user.phone,
          role: user.role as SeedUserRole,
        },
        partnerStore: user.partnerStore
          ? {
              id: user.partnerStore.id,
              userId: user.partnerStore.userId,
              storeName: user.partnerStore.storeName,
              legalName: user.partnerStore.legalName,
              city: user.partnerStore.city,
              address: user.partnerStore.address,
              phone: user.partnerStore.phone,
              verified: user.partnerStore.verified,
              verifiedAt: user.partnerStore.verifiedAt?.toISOString() ?? null,
              createdAt: user.partnerStore.createdAt.toISOString(),
            }
          : null,
      };
    },
    (db) => {
      const user = db.users.find((u) => u.email.toLowerCase() === normalizedEmail);
      if (!user) return { result: null };
      const valid = bcrypt.compareSync(password, user.passwordHash);
      if (!valid) return { result: null };
      const partnerStore =
        db.partnerStores.find((s) => s.userId === user.id) ?? null;
      return {
        result: {
          user: {
            id: user.id,
            email: user.email,
            name: user.name,
            phone: user.phone,
            role: user.role,
          },
          partnerStore,
        },
      };
    }
  );
}

export async function registerPartnerAccount(input: {
  email: string;
  password: string;
  name: string;
  storeName: string;
  city: string;
  address: string;
  phone: string;
  taxId: string | null;
}) {
  const normalizedEmail = input.email.trim().toLowerCase();
  const passwordHash = await bcrypt.hash(input.password, 10);

  return withDb(
    async () => {
      const existing = await prisma.user.findUnique({
        where: { email: normalizedEmail },
      });
      if (existing) {
        return { error: "EMAIL_EXISTS" as const };
      }
      const user = await prisma.user.create({
        data: {
          email: normalizedEmail,
          name: input.name,
          phone: input.phone,
          passwordHash,
          role: "PARTNER",
          partnerStore: {
            create: {
              storeName: input.storeName,
              city: input.city || "Toshkent",
              address: input.address,
              phone: input.phone,
              taxId: input.taxId,
              verified: false,
            },
          },
        },
        include: { partnerStore: true },
      });
      return {
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          phone: user.phone,
          role: user.role as SeedUserRole,
        },
        partnerStore: user.partnerStore
          ? toStoredPartnerStore(user.partnerStore)
          : null,
      };
    },
    (db) => {
      if (db.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
        return { result: { error: "EMAIL_EXISTS" as const } };
      }
      const now = new Date().toISOString();
      const userId = makeId("user");
      const storeId = makeId("partner");
      const user: StoredUser = {
        id: userId,
        email: normalizedEmail,
        name: input.name,
        phone: input.phone,
        passwordHash,
        role: "PARTNER",
        createdAt: now,
      };
      const store: StoredPartnerStore = {
        id: storeId,
        userId,
        storeName: input.storeName,
        legalName: null,
        city: input.city || "Toshkent",
        address: input.address || null,
        phone: input.phone,
        taxId: input.taxId,
        verified: false,
        verifiedAt: null,
        createdAt: now,
      };
      db.users.push(user);
      db.partnerStores.push(store);
      return {
        result: {
          user: {
            id: user.id,
            email: user.email,
            name: user.name,
            phone: user.phone,
            role: user.role,
          },
          partnerStore: store,
        },
        dirty: true,
      };
    }
  );
}

export async function getPartnerStore(partnerStoreId: string): Promise<StoredPartnerStore | null> {
  const { data } = await withDb(
    async () => {
      const s = await prisma.partnerStore.findUnique({ where: { id: partnerStoreId } });
      return s ? toStoredPartnerStore(s) : null;
    },
    (db) => ({ result: db.partnerStores.find((s) => s.id === partnerStoreId) ?? null }),
  );
  return data;
}

export async function getPartnerDashboardData(partnerStoreId: string) {
  return withDb(
    async () => {
      const store = await prisma.partnerStore.findUnique({
        where: { id: partnerStoreId },
      });
      const records = await prisma.imeiRecord.findMany({
        where: { partnerStoreId },
        orderBy: { createdAt: "desc" },
        include: { _count: { select: { checkLogs: true } } },
      });
      const totalChecks = records.reduce((acc, r) => acc + r._count.checkLogs, 0);
      return {
        store: store ? toStoredPartnerStore(store) : null,
        records: records.map((r) => ({
          ...toStoredImeiRecord(r),
          checkCount: r._count.checkLogs,
        })),
        totalChecks,
      };
    },
    (db) => {
      const store = db.partnerStores.find((s) => s.id === partnerStoreId) ?? null;
      const records = db.imeiRecords
        .filter((r) => r.partnerStoreId === partnerStoreId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((r) => ({
          ...r,
          checkCount: db.checkLogs.filter(
            (l) => l.imeiRecordId === r.id || recordMatchesImei(r, l.imei)
          ).length,
        }));
      const totalChecks = records.reduce((acc, r) => acc + r.checkCount, 0);
      return { result: { store, records, totalChecks } };
    }
  );
}

// Only an open credit can be paid off; a theft/loss flag or a closed record stays as it is.
const PAYABLE_STATUSES: Array<"INSTALLMENT" | "MDM_LOCKED"> = ["INSTALLMENT", "MDM_LOCKED"];

export async function markRecordPaidOff(recordId: string, partnerStoreId: string) {
  return withDb(
    async () => {
      const existing = await prisma.imeiRecord.findFirst({
        where: { id: recordId, partnerStoreId, status: { in: PAYABLE_STATUSES } },
      });
      if (!existing) return null;
      const updated = await prisma.imeiRecord.update({
        where: { id: recordId },
        data: {
          status: "PAID_OFF",
          paidOffAt: new Date(),
        },
      });
      return toStoredImeiRecord(updated);
    },
    (db) => {
      const rec = db.imeiRecords.find(
        (r) => r.id === recordId && r.partnerStoreId === partnerStoreId && (PAYABLE_STATUSES as string[]).includes(r.status)
      );
      if (!rec) return { result: null };
      rec.status = "PAID_OFF";
      rec.paidOffAt = new Date().toISOString();
      return { result: rec, dirty: true };
    }
  );
}

export async function getAdminOverview() {
  const todayStart = new Date(tashkentDayStart(Date.now()));

  return withDb(
    async () => {
      const [pendingReports, recentReports, partners, checksToday, flaggedHits] =
        await Promise.all([
          prisma.imeiRecord.findMany({
            where: { moderationStatus: "PENDING" },
            orderBy: { createdAt: "desc" },
          }),
          prisma.imeiRecord.findMany({
            orderBy: { createdAt: "desc" },
            take: 25,
          }),
          prisma.partnerStore.findMany({
            include: {
              user: { select: { email: true, name: true } },
              _count: { select: { imeiRecords: true } },
            },
            orderBy: { createdAt: "desc" },
          }),
          prisma.checkLog.count({
            where: { createdAt: { gte: todayStart } },
          }),
          prisma.checkLog.count({
            where: {
              resultStatus: { in: ["INSTALLMENT", "STOLEN", "LOST", "MDM_LOCKED"] },
            },
          }),
        ]);

      return {
        stats: {
          checksToday,
          flaggedDevicesPrevented: flaggedHits,
          pendingCount: pendingReports.length,
          activePartners: partners.filter((p) => p.verified).length,
        },
        pendingReports: pendingReports.map(toStoredImeiRecord),
        recentReports: recentReports.map(toStoredImeiRecord),
        partners: partners.map((p) => ({
          id: p.id,
          userId: p.userId,
          storeName: p.storeName,
          legalName: p.legalName,
          city: p.city,
          address: p.address,
          phone: p.phone,
          taxId: p.taxId,
          verified: p.verified,
          verifiedAt: p.verifiedAt?.toISOString() ?? null,
          createdAt: p.createdAt.toISOString(),
          ownerEmail: p.user.email,
          ownerName: p.user.name,
          recordCount: p._count.imeiRecords,
        })),
      };
    },
    (db) => {
      const todayIso = todayStart.toISOString();
      const pendingReports = db.imeiRecords
        .filter((r) => r.moderationStatus === "PENDING")
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const recentReports = [...db.imeiRecords]
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 25);
      const partners = db.partnerStores.map((p) => {
        const user = db.users.find((u) => u.id === p.userId);
        return {
          ...p,
          taxId: p.taxId ?? null,
          ownerEmail: user?.email ?? "",
          ownerName: user?.name ?? "",
          recordCount: db.imeiRecords.filter((r) => r.partnerStoreId === p.id)
            .length,
        };
      });
      const checksToday = db.checkLogs.filter(
        (l) => l.createdAt >= todayIso
      ).length;
      const flaggedHits = db.checkLogs.filter((l) =>
        ["INSTALLMENT", "STOLEN", "LOST", "MDM_LOCKED"].includes(l.resultStatus)
      ).length;

      return {
        result: {
          stats: {
            checksToday,
            flaggedDevicesPrevented: flaggedHits,
            pendingCount: pendingReports.length,
            activePartners: partners.filter((p) => p.verified).length,
          },
          pendingReports,
          recentReports,
          partners,
        },
      };
    }
  );
}

/** For .catch on an update by id: a row that does not exist is null (404 in the routes), like the demo branch. */
function nullIfMissing(err: unknown): null {
  if ((err as { code?: string }).code === "P2025") return null;
  throw err;
}

export async function moderateImeiRecord(
  recordId: string,
  action: "APPROVE" | "REJECT"
) {
  const moderationStatus: SeedModerationStatus =
    action === "APPROVE" ? "APPROVED" : "REJECTED";
  return withDb(
    async () => {
      const updated = await prisma.imeiRecord
        .update({ where: { id: recordId }, data: { moderationStatus } })
        .catch(nullIfMissing);
      return updated && toStoredImeiRecord(updated);
    },
    (db) => {
      const rec = db.imeiRecords.find((r) => r.id === recordId);
      if (!rec) return { result: null };
      rec.moderationStatus = moderationStatus;
      return { result: rec, dirty: true };
    }
  );
}

export async function setPartnerVerification(
  partnerId: string,
  verified: boolean
) {
  // Verifying a store publishes the records it entered while it was waiting for approval. Not the STOLEN/LOST
  // reports it filed with a customer's SMS code (COMMUNITY): those always wait for an admin.
  return withDb(
    async () => {
      const updated = await prisma.$transaction(async (tx) => {
        const store = await tx.partnerStore.update({
          where: { id: partnerId },
          data: {
            verified,
            verifiedAt: verified ? new Date() : null,
          },
        });
        if (verified) {
          await tx.imeiRecord.updateMany({
            where: { partnerStoreId: partnerId, sourceType: "PARTNER", moderationStatus: "PENDING" },
            data: { moderationStatus: "APPROVED" },
          });
        }
        return store;
      }).catch(nullIfMissing);
      return updated && toStoredPartnerStore(updated);
    },
    (db) => {
      const store = db.partnerStores.find((s) => s.id === partnerId);
      if (!store) return { result: null };
      store.verified = verified;
      store.verifiedAt = verified ? new Date().toISOString() : null;
      if (verified) {
        db.imeiRecords
          .filter((r) => r.partnerStoreId === partnerId && r.sourceType === "PARTNER" && r.moderationStatus === "PENDING")
          .forEach((r) => {
            r.moderationStatus = "APPROVED";
          });
      }
      return { result: store, dirty: true };
    }
  );
}
