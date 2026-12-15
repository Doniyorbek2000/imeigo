import { toCsv } from "./csv";
import { tashkentDayStart } from "./tashkent-time";
import { prisma } from "./prisma";
import { withDb } from "./store";

/** Who has registered, and what they saved: for the admin panel and the admin's Telegram menu. */

export interface AdminCounts {
  users: number;
  owners: number;
  stores: number;
  admins: number;
  phones: number;
  usersToday: number;
  telegramLinked: number;
  openFound: number;
  activeBanners: number;
}

export interface AdminUserPhone {
  imei: string;
  imei2: string | null;
  label: string | null;
  model: string | null;
  holderName: string | null;
  holderPhone: string | null;
  reported: boolean;
}

export interface AdminUserRow {
  id: string;
  name: string;
  /** Phone owners log in by phone ("tel:998…" key); stores and admins by email. */
  login: string;
  phone: string | null;
  email: string | null;
  role: "USER" | "PARTNER" | "ADMIN";
  storeName: string | null;
  telegramLinked: boolean;
  walletBalance: number;
  createdAt: string;
  phones: AdminUserPhone[];
}

export const ADMIN_USERS_LIMIT = 200;
/** shortcut: the export builds one in-memory file; stream it page by page if users ever pass this. */
export const ADMIN_USERS_EXPORT_LIMIT = 50_000;

const ROLE_UZ: Record<AdminUserRow["role"], string> = { USER: "Telefon egasi", PARTNER: "Do'kon", ADMIN: "Admin" };

/** The admin's user-list download: one row per user, their saved phones' IMEIs joined in one cell. */
export function usersCsv(rows: AdminUserRow[]): string {
  const head = ["Ism", "Rol", "Login", "Telefon", "Email", "Do'kon", "Telegram", "Hamyon (so'm)", "Telefonlar soni", "IMEI", "Ro'yxatdan o'tgan"];
  return toCsv(
    head,
    rows.map((u) => [
      u.name,
      ROLE_UZ[u.role],
      u.login,
      u.phone,
      u.email,
      u.storeName,
      u.telegramLinked ? "ha" : "yo'q",
      u.walletBalance,
      u.phones.length,
      u.phones.map((p) => [p.imei, p.imei2].filter(Boolean).join("/")).join("; "),
      u.createdAt,
    ]),
  );
}

function startOfToday(): Date {
  return new Date(tashkentDayStart(Date.now()));
}

export async function getAdminCounts(): Promise<AdminCounts> {
  const { data } = await withDb<AdminCounts>(
    async () => {
      const [users, owners, stores, admins, phones, usersToday, telegramLinked, openFound, activeBanners] = await Promise.all([
        prisma.user.count(),
        prisma.user.count({ where: { role: "USER" } }),
        prisma.user.count({ where: { role: "PARTNER" } }),
        prisma.user.count({ where: { role: "ADMIN" } }),
        prisma.ownedPhone.count(),
        prisma.user.count({ where: { createdAt: { gte: startOfToday() } } }),
        prisma.user.count({ where: { telegramChatId: { not: null } } }),
        prisma.foundReport.count({ where: { status: "OPEN" } }),
        prisma.banner.count({ where: { active: true } }),
      ]);
      return { users, owners, stores, admins, phones, usersToday, telegramLinked, openFound, activeBanners };
    },
    (db) => {
      const today = startOfToday().toISOString();
      return {
        result: {
          users: db.users.length,
          owners: db.users.filter((u) => u.role === "USER").length,
          stores: db.users.filter((u) => u.role === "PARTNER").length,
          admins: db.users.filter((u) => u.role === "ADMIN").length,
          phones: (db.ownedPhones ?? []).length,
          usersToday: db.users.filter((u) => u.createdAt >= today).length,
          telegramLinked: db.users.filter((u) => u.telegramChatId).length,
          openFound: (db.foundReports ?? []).filter((r) => r.status === "OPEN").length,
          activeBanners: (db.banners ?? []).filter((b) => b.active).length,
        },
      };
    },
  );
  return data;
}

/** "tel:998901234567" → "+998901234567"; other logins as they are. */
function loginOf(email: string): string {
  return email.startsWith("tel:") ? `+${email.slice(4)}` : email;
}

/**
 * Newest users first, optionally filtered by a search (name, phone digits, email, store name, or an IMEI of a saved phone)
 * and by role.
 */
export async function listAdminUsers(opts: { q?: string; role?: AdminUserRow["role"]; limit?: number }): Promise<AdminUserRow[]> {
  const q = (opts.q ?? "").trim().slice(0, 80);
  const digits = q.replace(/\D/g, "");
  const limit = Math.min(opts.limit ?? ADMIN_USERS_LIMIT, ADMIN_USERS_EXPORT_LIMIT);

  const { data } = await withDb<AdminUserRow[]>(
    async () => {
      const or = q
        ? [
            { name: { contains: q, mode: "insensitive" as const } },
            { email: { contains: q, mode: "insensitive" as const } },
            { ownerEmail: { contains: q, mode: "insensitive" as const } },
            { partnerStore: { is: { storeName: { contains: q, mode: "insensitive" as const } } } },
            ...(digits.length >= 4
              ? [
                  { phone: { contains: digits } },
                  { email: { contains: digits } },
                  { ownedPhones: { some: { OR: [{ imei: { contains: digits } }, { imei2: { contains: digits } }] } } },
                ]
              : []),
          ]
        : undefined;
      const rows = await prisma.user.findMany({
        where: { ...(opts.role ? { role: opts.role } : {}), ...(or ? { OR: or } : {}) },
        orderBy: { createdAt: "desc" },
        take: limit,
        include: { partnerStore: { select: { storeName: true } }, ownedPhones: { orderBy: { createdAt: "desc" } } },
      });
      return rows.map((u) => ({
        id: u.id,
        name: u.name,
        login: loginOf(u.email),
        phone: u.phone,
        email: u.email.startsWith("tel:") ? u.ownerEmail : u.email,
        role: u.role,
        storeName: u.partnerStore?.storeName ?? null,
        telegramLinked: Boolean(u.telegramChatId),
        walletBalance: u.walletBalance,
        createdAt: u.createdAt.toISOString(),
        phones: u.ownedPhones.map((p) => ({
          imei: p.imei,
          imei2: p.imei2,
          label: p.label,
          model: [p.brand, p.model].filter(Boolean).join(" ") || null,
          holderName: p.holderName,
          holderPhone: p.holderPhone,
          reported: Boolean(p.reportRecordId),
        })),
      }));
    },
    (db) => {
      const needle = q.toLowerCase();
      const phones = db.ownedPhones ?? [];
      const rows = db.users
        .filter((u) => !opts.role || u.role === opts.role)
        .filter((u) => {
          if (!needle) return true;
          const store = db.partnerStores.find((s) => s.userId === u.id);
          const mine = phones.filter((p) => p.userId === u.id);
          return (
            [u.name, u.email, u.ownerEmail ?? "", store?.storeName ?? ""].some((v) => v.toLowerCase().includes(needle)) ||
            (digits.length >= 4 && ((u.phone ?? "").includes(digits) || mine.some((p) => p.imei.includes(digits) || (p.imei2 ?? "").includes(digits))))
          );
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, limit)
        .map((u) => ({
          id: u.id,
          name: u.name,
          login: loginOf(u.email),
          phone: u.phone,
          email: u.email.startsWith("tel:") ? (u.ownerEmail ?? null) : u.email,
          role: u.role,
          storeName: db.partnerStores.find((s) => s.userId === u.id)?.storeName ?? null,
          telegramLinked: Boolean(u.telegramChatId),
          walletBalance: u.walletBalance ?? 0,
          createdAt: u.createdAt,
          phones: phones
            .filter((p) => p.userId === u.id)
            .map((p) => ({
              imei: p.imei,
              imei2: p.imei2,
              label: p.label,
              model: [p.brand, p.model].filter(Boolean).join(" ") || null,
              holderName: p.holderName ?? null,
              holderPhone: p.holderPhone ?? null,
              reported: Boolean(p.reportRecordId),
            })),
        }));
      return { result: rows };
    },
  );
  return data;
}

/** Everything known about one IMEI: registry records (any moderation state), who saved it, finder messages, check count. */
export async function lookupImeiForAdmin(imei: string) {
  const { data } = await withDb(
    async () => {
      const [records, owned, found, checks] = await Promise.all([
        prisma.imeiRecord.findMany({
          where: { OR: [{ imei }, { imei2: imei }] },
          orderBy: { createdAt: "desc" },
          take: 10,
          select: { status: true, moderationStatus: true, sourceType: true, storeName: true, contactInfo: true, createdAt: true, brand: true, model: true },
        }),
        prisma.ownedPhone.findMany({
          where: { OR: [{ imei }, { imei2: imei }] },
          take: 10,
          select: { holderName: true, holderPhone: true, backupPhone: true, user: { select: { name: true, phone: true } } },
        }),
        prisma.foundReport.findMany({ where: { imei }, orderBy: { createdAt: "desc" }, take: 5 }),
        prisma.checkLog.count({ where: { imei } }),
      ]);
      return {
        records: records.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
        owners: owned.map((o) => ({ name: o.user.name, phone: o.user.phone, holderName: o.holderName, holderPhone: o.holderPhone, backupPhone: o.backupPhone })),
        found: found.map((f) => ({ finderName: f.finderName, finderPhone: f.finderPhone, status: f.status, createdAt: f.createdAt.toISOString() })),
        checks,
      };
    },
    (db) => {
      const users = new Map(db.users.map((u) => [u.id, u]));
      return {
        result: {
          records: db.imeiRecords
            .filter((r) => r.imei === imei || r.imei2 === imei)
            .slice(0, 10)
            .map((r) => ({
              status: r.status as string,
              moderationStatus: r.moderationStatus as string,
              sourceType: r.sourceType,
              storeName: r.storeName,
              contactInfo: r.contactInfo,
              createdAt: r.createdAt,
              brand: r.brand,
              model: r.model,
            })),
          owners: (db.ownedPhones ?? [])
            .filter((p) => p.imei === imei || p.imei2 === imei)
            .map((p) => ({ name: users.get(p.userId)?.name ?? "?", phone: users.get(p.userId)?.phone ?? null, holderName: p.holderName ?? null, holderPhone: p.holderPhone ?? null, backupPhone: p.backupPhone ?? null })),
          found: (db.foundReports ?? []).filter((f) => f.imei === imei).map((f) => ({ finderName: f.finderName, finderPhone: f.finderPhone, status: f.status as string, createdAt: f.createdAt })),
          checks: db.checkLogs.filter((c) => c.imei === imei).length,
        },
      };
    },
  );
  return data;
}
