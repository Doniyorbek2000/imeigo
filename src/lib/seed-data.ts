import { buildValidImei } from "./luhn";
import { decodeTac } from "./tac-db";

export type SeedUserRole = "USER" | "PARTNER" | "ADMIN";
export type SeedImeiStatus =
  | "CLEAN"
  | "INSTALLMENT"
  | "STOLEN"
  | "LOST"
  | "MDM_LOCKED"
  | "PAID_OFF";
export type SeedModerationStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface SeedUser {
  id: string;
  email: string;
  name: string;
  phone: string;
  passwordPlain: string;
  role: SeedUserRole;
}

export interface SeedPartnerStore {
  id: string;
  userId: string;
  storeName: string;
  legalName: string;
  city: string;
  address: string;
  phone: string;
  verified: boolean;
  verifiedAt: string | null;
}

export interface SeedImeiRecord {
  id: string;
  imei: string;
  tac: string;
  brand: string;
  model: string;
  status: SeedImeiStatus;
  moderationStatus: SeedModerationStatus;
  sourceType: "PARTNER" | "COMMUNITY";
  storeName: string | null;
  contactInfo: string | null;
  description: string;
  proofUrl: string | null;
  contractNumber: string | null;
  reportedDate: string;
  paidOffAt: string | null;
  partnerStoreId: string | null;
  submittedById: string | null;
}

export const SEED_USERS: SeedUser[] = [
  {
    id: "user_admin_1",
    email: "admin@imeicheck.uz",
    name: "Azizbek Karimov (Admin)",
    phone: "+998 90 100 00 01",
    passwordPlain: "Admin123!",
    role: "ADMIN",
  },
  {
    id: "user_partner_1",
    email: "malika@smartstore.uz",
    name: "Sardor Alimov",
    phone: "+998 90 345 67 89",
    passwordPlain: "Partner123!",
    role: "PARTNER",
  },
  {
    id: "user_partner_2",
    email: "chorsu@barakanasiya.uz",
    name: "Dilshod Toshmatov",
    phone: "+998 93 555 44 33",
    passwordPlain: "Partner123!",
    role: "PARTNER",
  },
  {
    id: "user_partner_3",
    email: "samarkand@mobihub.uz",
    name: "Jasur Rahimov",
    phone: "+998 91 222 11 00",
    passwordPlain: "Partner123!",
    role: "PARTNER",
  },
];

export const SEED_PARTNER_STORES: SeedPartnerStore[] = [
  {
    id: "partner_store_1",
    userId: "user_partner_1",
    storeName: "Malika Smart Nasiya (B-14)",
    legalName: "SMART NASIYA SAVDO MCHJ",
    city: "Toshkent",
    address: "Malika bozori, B blok, 14-do'kon",
    phone: "+998 90 345 67 89",
    verified: true,
    verifiedAt: "2026-01-15T09:00:00.000Z",
  },
  {
    id: "partner_store_2",
    userId: "user_partner_2",
    storeName: "Baraka Mobile & Credit",
    legalName: "BARAKA TECH GROUP MCHJ",
    city: "Toshkent",
    address: "Chorsu, Beruniy ko'chasi 12",
    phone: "+998 93 555 44 33",
    verified: true,
    verifiedAt: "2026-02-10T10:30:00.000Z",
  },
  {
    id: "partner_store_3",
    userId: "user_partner_3",
    storeName: "Samarqand MobiHub (Yangi hamkor)",
    legalName: "MOBIHUB SAMARQAND XK",
    city: "Samarqand",
    address: "Mirzo Ulug'bek ko'chasi 48",
    phone: "+998 91 222 11 00",
    verified: false,
    verifiedAt: null,
  },
];

function makeRecord(
  id: string,
  first14: string,
  opts: Omit<SeedImeiRecord, "id" | "imei" | "tac" | "brand" | "model">
): SeedImeiRecord {
  const imei = buildValidImei(first14);
  const info = decodeTac(imei);
  return {
    id,
    imei,
    tac: info.tac,
    brand: info.brand,
    model: info.model,
    ...opts,
  };
}

export const SEED_IMEI_RECORDS: SeedImeiRecord[] = [
  // 1-3: Active Installment / Nasiya records (Yellow warning)
  makeRecord("rec_1", "35891244019283", {
    status: "INSTALLMENT",
    moderationStatus: "APPROVED",
    sourceType: "PARTNER",
    storeName: "Malika Smart Nasiya (B-14)",
    contactInfo: "+998 90 345 67 89",
    description:
      "12 oylik nasiya shartnomasi asosida sotilgan. Hali 7 oylik to'lov muddati qolgan. Sotishdan oldin do'kon bilan tasdiqlang.",
    proofUrl: "/demo/contract-1042.jpg",
    contractNumber: "NS-2026-1042",
    reportedDate: "2026-08-14T11:20:00.000Z",
    paidOffAt: null,
    partnerStoreId: "partner_store_1",
    submittedById: "user_partner_1",
  }),
  makeRecord("rec_2", "35267890112233", {
    status: "INSTALLMENT",
    moderationStatus: "APPROVED",
    sourceType: "PARTNER",
    storeName: "Baraka Mobile & Credit",
    contactInfo: "+998 93 555 44 33",
    description:
      "6 oylik muddatli to'lovga berilgan Galaxy S24 Ultra. Knox Guard faol holatda bo'lishi mumkin.",
    proofUrl: null,
    contractNumber: "BRK-8831",
    reportedDate: "2026-09-02T14:15:00.000Z",
    paidOffAt: null,
    partnerStoreId: "partner_store_2",
    submittedById: "user_partner_2",
  }),
  makeRecord("rec_3", "86420106554433", {
    status: "INSTALLMENT",
    moderationStatus: "APPROVED",
    sourceType: "COMMUNITY",
    storeName: "Foydalanuvchi hisoboti (Shartnoma ilova qilingan)",
    contactInfo: "+998 97 700 12 34",
    description:
      "Hamkor do'kon orqali nasiyaga olingan qurilma to'lovlari to'liq yopilmagan deb xabar berilgan.",
    proofUrl: "/demo/receipt-redmi.jpg",
    contractNumber: "UN-55210",
    reportedDate: "2026-10-05T09:00:00.000Z",
    paidOffAt: null,
    partnerStoreId: null,
    submittedById: null,
  }),
  makeRecord("rec_4", "35847120445566", {
    status: "INSTALLMENT",
    moderationStatus: "APPROVED",
    sourceType: "PARTNER",
    storeName: "Malika Smart Nasiya (B-14)",
    contactInfo: "+998 90 345 67 89",
    description:
      "Galaxy A55 5G — 9 oylik nasiya shartnomasi bo'yicha faol qarzdorlik mavjud.",
    proofUrl: null,
    contractNumber: "NS-2026-1190",
    reportedDate: "2026-10-20T16:40:00.000Z",
    paidOffAt: null,
    partnerStoreId: "partner_store_1",
    submittedById: "user_partner_1",
  }),

  // 5-8: Red flagged records (Stolen, Lost, MDM Locked)
  makeRecord("rec_5", "35614582998877", {
    status: "STOLEN",
    moderationStatus: "APPROVED",
    sourceType: "COMMUNITY",
    storeName: "Chilonzor tumani (Foydalanuvchi arizasi)",
    contactInfo: "+998 99 811 22 33",
    description:
      "Quti va original chek egasida mavjud. Toshkentda o'g'irlab ketilgani haqida ariza va IIB murojaati raqami taqdim etilgan.",
    proofUrl: "/demo/police-report.jpg",
    contractNumber: "IIV-102-4491",
    reportedDate: "2026-09-18T19:00:00.000Z",
    paidOffAt: null,
    partnerStoreId: null,
    submittedById: null,
  }),
  makeRecord("rec_6", "35482911776655", {
    status: "MDM_LOCKED",
    moderationStatus: "APPROVED",
    sourceType: "PARTNER",
    storeName: "Baraka Mobile & Credit",
    contactInfo: "+998 93 555 44 33",
    description:
      "Korporativ / do'kon MDM profili (Device Management) bilan qulflangan. Reset qilinganda qayta bloklanadi.",
    proofUrl: null,
    contractNumber: "MDM-2026-77",
    reportedDate: "2026-10-12T12:10:00.000Z",
    paidOffAt: null,
    partnerStoreId: "partner_store_2",
    submittedById: "user_partner_2",
  }),
  makeRecord("rec_7", "86314507123456", {
    status: "LOST",
    moderationStatus: "APPROVED",
    sourceType: "COMMUNITY",
    storeName: "Sergeli bozori atrofi (Yo'qolgan)",
    contactInfo: "+998 94 401 50 60",
    description:
      "Honor X9b 5G taksida tushib qolgan. Qaytarib beruvchiga mukofot bor, quti hujjatlari tasdiqlangan.",
    proofUrl: "/demo/box-photo.jpg",
    contractNumber: null,
    reportedDate: "2026-11-01T08:30:00.000Z",
    paidOffAt: null,
    partnerStoreId: null,
    submittedById: null,
  }),
  makeRecord("rec_8", "35510294881122", {
    status: "MDM_LOCKED",
    moderationStatus: "APPROVED",
    sourceType: "COMMUNITY",
    storeName: "Servis markazi hisoboti (Abu Saxiy)",
    contactInfo: "+998 90 777 88 99",
    description:
      "Samsung Galaxy S23 Ultra — Knox Guard (KG Locked) chetlab o'tilgan (bypass), yangilanishdan keyin bloklanish xavfi yuqori.",
    proofUrl: null,
    contractNumber: null,
    reportedDate: "2026-11-10T15:00:00.000Z",
    paidOffAt: null,
    partnerStoreId: null,
    submittedById: null,
  }),

  // 9-10: Paid Off (Clean history — customer finished paying!)
  makeRecord("rec_9", "35940155223344", {
    status: "PAID_OFF",
    moderationStatus: "APPROVED",
    sourceType: "PARTNER",
    storeName: "Malika Smart Nasiya (B-14)",
    contactInfo: "+998 90 345 67 89",
    description:
      "Avval nasiyaga olingan iPhone 16 Pro barcha to'lovlari to'liq yopilgan (PAID_OFF).",
    proofUrl: null,
    contractNumber: "NS-2026-0301",
    reportedDate: "2026-03-01T10:00:00.000Z",
    paidOffAt: "2026-11-05T14:20:00.000Z",
    partnerStoreId: "partner_store_1",
    submittedById: "user_partner_1",
  }),
  makeRecord("rec_10", "86192307334455", {
    status: "CLEAN",
    moderationStatus: "APPROVED",
    sourceType: "PARTNER",
    storeName: "Baraka Mobile & Credit",
    contactInfo: "+998 93 555 44 33",
    description: "Do'kon tomonidan naqd savdo va toza tarix bilan tasdiqlangan qurilma.",
    proofUrl: null,
    contractNumber: "BRK-CASH-109",
    reportedDate: "2026-07-19T13:00:00.000Z",
    paidOffAt: "2026-07-19T13:00:00.000Z",
    partnerStoreId: "partner_store_2",
    submittedById: "user_partner_2",
  }),

  // 11-12: Pending moderation records (for Admin panel testing!)
  makeRecord("rec_11", "35391210667788", {
    status: "INSTALLMENT",
    moderationStatus: "PENDING",
    sourceType: "COMMUNITY",
    storeName: "Yunusobod Smart Shop",
    contactInfo: "+998 95 123 45 67",
    description:
      "Xaridor tomonidan yuborilgan yangi xabar: iPhone 13 Pro haligacha kreditda ekani aytilmoqda.",
    proofUrl: "/demo/pending-proof-1.jpg",
    contractNumber: "YN-2026-99",
    reportedDate: "2026-11-27T11:00:00.000Z",
    paidOffAt: null,
    partnerStoreId: null,
    submittedById: null,
  }),
  makeRecord("rec_12", "86554106990011", {
    status: "STOLEN",
    moderationStatus: "PENDING",
    sourceType: "COMMUNITY",
    storeName: "Andijon markaziy bozori",
    contactInfo: "+998 91 654 32 10",
    description:
      "POCO X6 Pro 5G o'g'irlangani bo'yicha moderator tasdig'ini kutayotgan ariza.",
    proofUrl: "/demo/pending-proof-2.jpg",
    contractNumber: null,
    reportedDate: "2026-11-28T07:45:00.000Z",
    paidOffAt: null,
    partnerStoreId: null,
    submittedById: null,
  }),
];

// Additional guaranteed clean test IMEIs (not present in SEED_IMEI_RECORDS)
export const SAMPLE_CLEAN_TEST_IMEIS = [
  buildValidImei("35720109123456"), // iPhone 12 (Clean)
  buildValidImei("86789205987654"), // Redmi Note 13 (Clean)
];
