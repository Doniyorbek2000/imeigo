import "dotenv/config";
import { PrismaClient, ImeiStatus, ModerationStatus, UserRole, CheckChannel } from "@prisma/client";
import bcrypt from "bcryptjs";
import { createHash } from "crypto";
import {
  SEED_USERS,
  SEED_PARTNER_STORES,
  SEED_IMEI_RECORDS,
  SAMPLE_CLEAN_TEST_IMEIS,
} from "../src/lib/seed-data";

const prisma = new PrismaClient();

async function main() {
  // Demo data has public passwords (Admin123!) and fake stolen IMEIs that would mislead real buyers.
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to seed demo data into a production database.");
  }
  console.log("Seeding IMEI Check & Device Verification Platform (UZ)...");

  for (const user of SEED_USERS) {
    const passwordHash = await bcrypt.hash(user.passwordPlain, 10);
    await prisma.user.upsert({
      where: { email: user.email },
      update: {
        name: user.name,
        phone: user.phone,
        role: user.role as UserRole,
        passwordHash,
      },
      create: {
        id: user.id,
        email: user.email,
        name: user.name,
        phone: user.phone,
        role: user.role as UserRole,
        passwordHash,
      },
    });
  }

  for (const store of SEED_PARTNER_STORES) {
    await prisma.partnerStore.upsert({
      where: { id: store.id },
      update: {
        storeName: store.storeName,
        legalName: store.legalName,
        city: store.city,
        address: store.address,
        phone: store.phone,
        verified: store.verified,
        verifiedAt: store.verifiedAt ? new Date(store.verifiedAt) : null,
      },
      create: {
        id: store.id,
        userId: store.userId,
        storeName: store.storeName,
        legalName: store.legalName,
        city: store.city,
        address: store.address,
        phone: store.phone,
        verified: store.verified,
        verifiedAt: store.verifiedAt ? new Date(store.verifiedAt) : null,
      },
    });
  }

  for (const record of SEED_IMEI_RECORDS) {
    await prisma.imeiRecord.upsert({
      where: { id: record.id },
      update: {
        imei: record.imei,
        tac: record.tac,
        brand: record.brand,
        model: record.model,
        status: record.status as ImeiStatus,
        moderationStatus: record.moderationStatus as ModerationStatus,
        sourceType: record.sourceType,
        storeName: record.storeName,
        contactInfo: record.contactInfo,
        description: record.description,
        proofUrl: record.proofUrl,
        contractNumber: record.contractNumber,
        reportedDate: new Date(record.reportedDate),
        paidOffAt: record.paidOffAt ? new Date(record.paidOffAt) : null,
        partnerStoreId: record.partnerStoreId,
        submittedById: record.submittedById,
      },
      create: {
        id: record.id,
        imei: record.imei,
        tac: record.tac,
        brand: record.brand,
        model: record.model,
        status: record.status as ImeiStatus,
        moderationStatus: record.moderationStatus as ModerationStatus,
        sourceType: record.sourceType,
        storeName: record.storeName,
        contactInfo: record.contactInfo,
        description: record.description,
        proofUrl: record.proofUrl,
        contractNumber: record.contractNumber,
        reportedDate: new Date(record.reportedDate),
        paidOffAt: record.paidOffAt ? new Date(record.paidOffAt) : null,
        partnerStoreId: record.partnerStoreId,
        submittedById: record.submittedById,
      },
    });
  }

  // Backfill the Zero-PII hash for every record that predates the column.
  const unhashed = await prisma.imeiRecord.findMany({
    where: { imeiSha256: null },
    select: { id: true, imei: true },
  });
  for (const r of unhashed) {
    await prisma.imeiRecord.update({
      where: { id: r.id },
      data: { imeiSha256: createHash("sha256").update(r.imei).digest("hex") },
    });
  }

  const existingLogs = await prisma.checkLog.count();
  if (existingLogs === 0) {
    const sampleLogs = [
      {
        imei: SEED_IMEI_RECORDS[0].imei,
        tac: SEED_IMEI_RECORDS[0].tac,
        luhnValid: true,
        resultStatus: "INSTALLMENT",
        channel: CheckChannel.WEB,
        imeiRecordId: SEED_IMEI_RECORDS[0].id,
      },
      {
        imei: SEED_IMEI_RECORDS[4].imei,
        tac: SEED_IMEI_RECORDS[4].tac,
        luhnValid: true,
        resultStatus: "STOLEN",
        channel: CheckChannel.TELEGRAM,
        imeiRecordId: SEED_IMEI_RECORDS[4].id,
      },
      {
        imei: SAMPLE_CLEAN_TEST_IMEIS[0],
        tac: SAMPLE_CLEAN_TEST_IMEIS[0].slice(0, 8),
        luhnValid: true,
        resultStatus: "CLEAN",
        channel: CheckChannel.WEB,
        imeiRecordId: null,
      },
    ];

    for (const log of sampleLogs) {
      await prisma.checkLog.create({ data: log });
    }
  }

  console.log(`Seeded ${SEED_USERS.length} users, ${SEED_PARTNER_STORES.length} partners, ${SEED_IMEI_RECORDS.length} IMEI records.`);
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
