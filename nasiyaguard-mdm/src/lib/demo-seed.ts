/**
 * Demo DB seed — single source for both the local JSON demo store
 * (written by store.ts on first use) and `npm run db:seed` (prisma/seed.ts).
 */

import * as bcrypt from "bcryptjs";
import type { LocalDemoDb } from "./store";

async function hashPass(p: string) {
  return bcrypt.hash(p, 10);
}

export async function buildDemoSeed(): Promise<LocalDemoDb> {
  const now = new Date();
  const daysAgo = (n: number) =>
    new Date(now.getTime() - n * 86_400_000).toISOString();
  const daysFromNow = (n: number) =>
    new Date(now.getTime() + n * 86_400_000).toISOString();

  const store1Id = "store-001";
  const store2Id = "store-002";
  const store3Id = "store-003";

  const device1Id = "dev-001";
  const device2Id = "dev-002";
  const device3Id = "dev-003";
  const device4Id = "dev-004";
  const device5Id = "dev-005";

  // Demo logins: superadmin@nasiyaguard.uz / SuperAdmin123!, malika|baraka@nasiyaguard.uz / Store123!
  const superHash = await hashPass("SuperAdmin123!");
  const storeHash = await hashPass("Store123!");

  return {
    stores: [
      {
        id: store1Id,
        name: "Smart Gadgets Toshkent",
        ownerName: "Malika Yusupova",
        phone: "+998901234567",
        city: "Toshkent",
        licenseCredits: 50,
        isVerified: true,
        createdAt: daysAgo(60),
      },
      {
        id: store2Id,
        name: "Baraka Mobile Samarqand",
        ownerName: "Baraka Nazarov",
        phone: "+998931234567",
        city: "Samarqand",
        licenseCredits: 20,
        isVerified: true,
        createdAt: daysAgo(45),
      },
      {
        id: store3Id,
        name: "TechnoCenter Namangan",
        ownerName: "Olim Sharipov",
        phone: "+998971234567",
        city: "Namangan",
        licenseCredits: 5,
        isVerified: false,
        createdAt: daysAgo(10),
      },
    ],
    users: [
      {
        id: "user-super-001",
        email: "superadmin@nasiyaguard.uz",
        passwordHash: superHash,
        role: "SUPER_ADMIN",
        storeId: null,
        createdAt: daysAgo(90),
      },
      {
        id: "user-store-001",
        email: "malika@nasiyaguard.uz",
        passwordHash: storeHash,
        role: "STORE_ADMIN",
        storeId: store1Id,
        createdAt: daysAgo(60),
      },
      {
        id: "user-store-002",
        email: "baraka@nasiyaguard.uz",
        passwordHash: storeHash,
        role: "STORE_ADMIN",
        storeId: store2Id,
        createdAt: daysAgo(45),
      },
    ],
    devices: [
      {
        id: device1Id,
        imei: "356938035643809",
        serialNumber: "SN-SAMSUNG-001",
        model: "Samsung Galaxy A54",
        platform: "ANDROID",
        fcmToken: "fcm-token-device-001-demo",
        enrollmentCode: "ENC-SMART-001",
        customerName: "Jasur Toshmatov",
        customerPhone: "+998901111111",
        status: "ACTIVE",
        totalDebt: 4_500_000,
        paidAmount: 1_500_000,
        lastSeen: daysAgo(0),
        batteryPercent: 72,
        latitude: 41.299496,
        longitude: 69.240073,
        lockMessage: null,
        storeId: store1Id,
        createdAt: daysAgo(45),
      },
      {
        id: device2Id,
        imei: "490154203237518",
        serialNumber: "SN-XIAOMI-002",
        model: "Xiaomi Redmi Note 12",
        platform: "ANDROID",
        fcmToken: "fcm-token-device-002-demo",
        enrollmentCode: "ENC-SMART-002",
        customerName: "Nilufar Karimova",
        customerPhone: "+998902222222",
        status: "LOCKED",
        totalDebt: 3_200_000,
        paidAmount: 800_000,
        lastSeen: daysAgo(2),
        batteryPercent: 15,
        latitude: 41.311081,
        longitude: 69.279737,
        lockMessage:
          "Qurilma bloklangan! To'lov amalga oshirilmagan. Smart Gadgets: +998901234567",
        storeId: store1Id,
        createdAt: daysAgo(60),
      },
      {
        id: device3Id,
        imei: "012345678901234",
        serialNumber: "SN-IPHONE-003",
        model: "iPhone 13",
        platform: "IOS",
        fcmToken: null,
        enrollmentCode: "ENC-BARAKA-001",
        customerName: "Sherzod Mirzayev",
        customerPhone: "+998933333333",
        status: "WARNING",
        totalDebt: 8_000_000,
        paidAmount: 2_000_000,
        lastSeen: daysAgo(5),
        batteryPercent: 45,
        latitude: 39.654030,
        longitude: 66.959680,
        lockMessage: null,
        storeId: store2Id,
        createdAt: daysAgo(90),
      },
      {
        id: device4Id,
        imei: "867400020869496",
        serialNumber: "SN-SAMSUNG-004",
        model: "Samsung Galaxy S22",
        platform: "ANDROID",
        fcmToken: "fcm-token-device-004-demo",
        enrollmentCode: "ENC-SMART-003",
        customerName: "Gulnora Hamidova",
        customerPhone: "+998904444444",
        status: "PAID_OFF",
        totalDebt: 6_000_000,
        paidAmount: 6_000_000,
        lastSeen: daysAgo(30),
        batteryPercent: null,
        latitude: null,
        longitude: null,
        lockMessage: null,
        storeId: store1Id,
        createdAt: daysAgo(180),
      },
      {
        id: device5Id,
        imei: "352099001761481",
        serialNumber: "SN-VIVO-005",
        model: "Vivo Y35",
        platform: "ANDROID",
        fcmToken: "fcm-token-device-005-demo",
        enrollmentCode: "ENC-BARAKA-002",
        customerName: "Firdavs Umarov",
        customerPhone: "+998935555555",
        status: "LOCKED",
        totalDebt: 2_800_000,
        paidAmount: 0,
        lastSeen: daysAgo(1),
        batteryPercent: 33,
        latitude: 39.670345,
        longitude: 66.975230,
        lockMessage:
          "To'lov muddati o'tdi! Baraka Mobile: +998931234567",
        storeId: store2Id,
        createdAt: daysAgo(30),
      },
    ],
    paymentSchedules: [
      {
        id: "sched-001",
        deviceId: device1Id,
        dueDate: daysAgo(30),
        amount: 750_000,
        status: "PAID",
        paidAt: daysAgo(28),
        provider: "CLICK",
        transactionId: "click-tx-123456",
      },
      {
        id: "sched-002",
        deviceId: device1Id,
        dueDate: daysFromNow(5),
        amount: 750_000,
        status: "PENDING",
        paidAt: null,
        provider: null,
        transactionId: null,
      },
      {
        id: "sched-003",
        deviceId: device2Id,
        dueDate: daysAgo(15),
        amount: 800_000,
        status: "OVERDUE",
        paidAt: null,
        provider: null,
        transactionId: null,
      },
      {
        id: "sched-004",
        deviceId: device3Id,
        dueDate: daysAgo(10),
        amount: 1_000_000,
        status: "OVERDUE",
        paidAt: null,
        provider: null,
        transactionId: null,
      },
      {
        id: "sched-005",
        deviceId: device4Id,
        dueDate: daysAgo(60),
        amount: 1_000_000,
        status: "PAID",
        paidAt: daysAgo(55),
        provider: "PAYME",
        transactionId: "payme-tx-789012",
      },
      {
        id: "sched-006",
        deviceId: device5Id,
        dueDate: daysAgo(5),
        amount: 700_000,
        status: "OVERDUE",
        paidAt: null,
        provider: null,
        transactionId: null,
      },
    ],
    commandLogs: [
      {
        id: "cmd-001",
        deviceId: device2Id,
        command: "LOCK",
        issuedBy: "malika@nasiyaguard.uz",
        executedAt: daysAgo(2),
        createdAt: daysAgo(2),
      },
      {
        id: "cmd-002",
        deviceId: device4Id,
        command: "UNLOCK",
        issuedBy: "malika@nasiyaguard.uz",
        executedAt: daysAgo(30),
        createdAt: daysAgo(30),
      },
      {
        id: "cmd-003",
        deviceId: device5Id,
        command: "LOCK",
        issuedBy: "baraka@nasiyaguard.uz",
        executedAt: daysAgo(1),
        createdAt: daysAgo(1),
      },
    ],
  };
}
