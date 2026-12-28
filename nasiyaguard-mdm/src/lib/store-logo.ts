import { prisma } from "./prisma";
import { withDb, writeDemoDb } from "./store";

export const MAX_LOGO_BYTES = 200_000;
const MAX_LOGO_SIDE = 512;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** The PNG the panel made from the picked picture, or null for anything else. */
export function parseLogo(base64: unknown): Buffer | null {
  if (typeof base64 !== "string" || base64.length > (MAX_LOGO_BYTES * 4) / 3 + 4) return null;
  const png = Buffer.from(base64, "base64");
  if (png.length < 33 || !png.subarray(0, 8).equals(PNG_SIGNATURE) || png.toString("latin1", 12, 16) !== "IHDR") return null;
  const sides = [png.readUInt32BE(16), png.readUInt32BE(20)];
  return sides.every((side) => side > 0 && side <= MAX_LOGO_SIDE) ? png : null;
}

/** `null` removes the logo. */
export async function setStoreLogo(storeId: string, png: Buffer | null): Promise<void> {
  await withDb(
    async () => {
      if (!png) return void (await prisma.storeLogo.deleteMany({ where: { storeId } }));
      const data = { png: new Uint8Array(png) };
      await prisma.storeLogo.upsert({ where: { storeId }, create: { storeId, ...data }, update: data });
    },
    (db) => {
      const { [storeId]: _old, ...others } = db.storeLogos ?? {};
      db.storeLogos = png ? { ...others, [storeId]: { png: png.toString("base64"), updatedAt: new Date().toISOString() } } : others;
      writeDemoDb(db);
    }
  );
}

export async function getStoreLogo(storeId: string): Promise<Buffer | null> {
  return withDb<Buffer | null>(
    async () => {
      const row = await prisma.storeLogo.findUnique({ where: { storeId } });
      return row && Buffer.from(row.png);
    },
    (db) => (db.storeLogos?.[storeId] ? Buffer.from(db.storeLogos[storeId].png, "base64") : null)
  );
}

/** Address under the app's base path. It changes with every new picture, so phones know when to download it again. */
export async function storeLogoPath(storeId: string): Promise<string | null> {
  const updatedAt = await withDb<string | null>(
    async () => (await prisma.storeLogo.findUnique({ where: { storeId }, select: { updatedAt: true } }))?.updatedAt.toISOString() ?? null,
    (db) => db.storeLogos?.[storeId]?.updatedAt ?? null
  );
  return updatedAt && `/api/store-logo/${storeId}?v=${Date.parse(updatedAt)}`;
}
