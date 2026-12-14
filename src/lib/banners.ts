import { prisma } from "./prisma";
import { makeId, withDb } from "./store";

/** Admin-managed ads on the app home screen. */

export const MAX_BANNERS = 10;
export const BANNER_MAX_BYTES = 2 * 1024 * 1024;
export const BANNER_TITLE_MAX = 80;
const LINK_MAX = 500;

export type BannerImageType = "image/png" | "image/jpeg" | "image/webp";

export interface BannerView {
  id: string;
  title: string | null;
  linkUrl: string | null;
  sortOrder: number;
  active: boolean;
  /** Changes whenever the banner does: busts the long-cached image URL. */
  version: number;
}

/** Demo-DB row; the image is base64 there. */
export interface StoredBanner {
  id: string;
  title: string | null;
  linkUrl: string | null;
  imageType: BannerImageType;
  imageBase64: string;
  sortOrder: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

/** The real type from the file's first bytes; the browser-sent MIME type is not trusted. */
export function sniffImageType(bytes: Uint8Array): BannerImageType | null {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.slice(from, to));
  if (bytes.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  return null;
}

/**
 * A banner link: an https/http URL or a path on this site ("/report"). Anything else (javascript:, data:) is refused.
 * Returns undefined for invalid input, null for "no link".
 */
export function parseBannerLink(raw: unknown): string | null | undefined {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== "string") return undefined;
  const link = raw.trim();
  if (!link) return null;
  if (link.length > LINK_MAX) return undefined;
  if (/^\/(?!\/)[^\s]*$/.test(link)) return link;
  try {
    const url = new URL(link);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

export function parseBannerTitle(raw: unknown): string | null {
  return typeof raw === "string" ? raw.trim().slice(0, BANNER_TITLE_MAX) || null : null;
}

type Row = { id: string; title: string | null; linkUrl: string | null; sortOrder: number; active: boolean; updatedAt: Date | string };

function toView(r: Row): BannerView {
  return { id: r.id, title: r.title, linkUrl: r.linkUrl, sortOrder: r.sortOrder, active: r.active, version: new Date(r.updatedAt).getTime() };
}

const byOrder = (a: Row, b: Row) => a.sortOrder - b.sortOrder || String(a.id).localeCompare(String(b.id));

export async function listBanners(onlyActive: boolean): Promise<BannerView[]> {
  const { data } = await withDb<BannerView[]>(
    async () =>
      (
        await prisma.banner.findMany({
          where: onlyActive ? { active: true } : undefined,
          select: { id: true, title: true, linkUrl: true, sortOrder: true, active: true, updatedAt: true },
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        })
      ).map(toView),
    (db) => ({ result: (db.banners ?? []).filter((b) => !onlyActive || b.active).sort(byOrder).map(toView) }),
  );
  return data;
}

/** Banners for the home screen; an empty list (and the default hero) if the database is unreachable. */
export async function listPublicBanners(): Promise<BannerView[]> {
  try {
    return await listBanners(true);
  } catch (err) {
    console.error("[banners] list failed", err);
    return [];
  }
}

export async function getBannerImage(id: string): Promise<{ type: string; bytes: Uint8Array } | null> {
  const { data } = await withDb<{ type: string; bytes: Uint8Array } | null>(
    async () => {
      const row = await prisma.banner.findUnique({ where: { id }, select: { imageType: true, imageData: true } });
      return row ? { type: row.imageType, bytes: new Uint8Array(row.imageData) } : null;
    },
    (db) => {
      const row = (db.banners ?? []).find((b) => b.id === id);
      return { result: row ? { type: row.imageType, bytes: new Uint8Array(Buffer.from(row.imageBase64, "base64")) } : null };
    },
  );
  return data;
}

export type CreateBannerResult = { banner: BannerView } | { error: "LIMIT" };

/** Adds a banner at the end of the list. The caller has already checked the image (sniffImageType, size). */
export async function createBanner(input: {
  title: string | null;
  linkUrl: string | null;
  imageType: BannerImageType;
  bytes: Uint8Array;
}): Promise<CreateBannerResult> {
  const { data } = await withDb<CreateBannerResult>(
    async () =>
      prisma.$transaction(async (tx) => {
        const count = await tx.banner.count();
        if (count >= MAX_BANNERS) return { error: "LIMIT" as const };
        const last = await tx.banner.aggregate({ _max: { sortOrder: true } });
        const row = await tx.banner.create({
          data: {
            title: input.title,
            linkUrl: input.linkUrl,
            imageType: input.imageType,
            imageData: Buffer.from(input.bytes),
            sortOrder: (last._max.sortOrder ?? 0) + 1,
          },
        });
        return { banner: toView(row) };
      }),
    (db) => {
      const list = db.banners ?? [];
      if (list.length >= MAX_BANNERS) return { result: { error: "LIMIT" } };
      const now = new Date().toISOString();
      const row: StoredBanner = {
        id: makeId("ban"),
        title: input.title,
        linkUrl: input.linkUrl,
        imageType: input.imageType,
        imageBase64: Buffer.from(input.bytes).toString("base64"),
        sortOrder: Math.max(0, ...list.map((b) => b.sortOrder)) + 1,
        active: true,
        createdAt: now,
        updatedAt: now,
      };
      db.banners = [...list, row];
      return { result: { banner: toView(row) }, dirty: true };
    },
  );
  return data;
}

export interface BannerPatch {
  title?: string | null;
  linkUrl?: string | null;
  active?: boolean;
}

export async function updateBanner(id: string, patch: BannerPatch): Promise<BannerView | null> {
  const { data } = await withDb<BannerView | null>(
    async () => {
      const exists = await prisma.banner.count({ where: { id } });
      if (!exists) return null;
      return toView(await prisma.banner.update({ where: { id }, data: patch }));
    },
    (db) => {
      const list = db.banners ?? [];
      const idx = list.findIndex((b) => b.id === id);
      if (idx < 0) return { result: null };
      const row = { ...list[idx], ...patch, updatedAt: new Date().toISOString() };
      db.banners = list.map((b, i) => (i === idx ? row : b));
      return { result: toView(row), dirty: true };
    },
  );
  return data;
}

/** Swaps the banner with its neighbour, then renumbers all of them 1..n (at most 10 rows). */
export async function moveBanner(id: string, direction: "up" | "down"): Promise<boolean> {
  const ids = (await listBanners(false)).map((b) => b.id);
  const idx = ids.indexOf(id);
  const to = direction === "up" ? idx - 1 : idx + 1;
  if (idx < 0 || to < 0 || to >= ids.length) return false;
  const order = ids.map((x, i) => (i === idx ? ids[to] : i === to ? ids[idx] : x));
  await withDb<boolean>(
    async () => {
      await prisma.$transaction(order.map((bannerId, i) => prisma.banner.update({ where: { id: bannerId }, data: { sortOrder: i + 1 } })));
      return true;
    },
    (db) => {
      db.banners = (db.banners ?? []).map((row) => ({ ...row, sortOrder: order.indexOf(row.id) + 1 }));
      return { result: true, dirty: true };
    },
  );
  return true;
}

export async function deleteBanner(id: string): Promise<boolean> {
  const { data } = await withDb<boolean>(
    async () => (await prisma.banner.deleteMany({ where: { id } })).count > 0,
    (db) => {
      const before = (db.banners ?? []).length;
      db.banners = (db.banners ?? []).filter((b) => b.id !== id);
      return { result: db.banners.length < before, dirty: true };
    },
  );
  return data;
}

/** Validates an uploaded image and creates the banner. Shared by the admin web form and the Telegram bot. */
export async function createBannerFromUpload(input: {
  bytes: Uint8Array;
  title: unknown;
  linkUrl: unknown;
}): Promise<CreateBannerResult | { error: "BAD_IMAGE" | "TOO_LARGE" | "BAD_LINK" }> {
  if (input.bytes.length > BANNER_MAX_BYTES) return { error: "TOO_LARGE" };
  const imageType = sniffImageType(input.bytes);
  if (!imageType) return { error: "BAD_IMAGE" };
  const linkUrl = parseBannerLink(input.linkUrl);
  if (linkUrl === undefined) return { error: "BAD_LINK" };
  return createBanner({ title: parseBannerTitle(input.title), linkUrl, imageType, bytes: input.bytes });
}
