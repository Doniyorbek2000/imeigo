import type { AppPlatform, AppReleaseInfo, AppReleases } from "./app-version";
import { prisma } from "./prisma";
import { PLAY_STORE_URL } from "./seo";
import { withDb } from "./store";

/** The store app's "please update" prompt: the admin records each store release; older installed apps are asked to update. */

export interface StoredAppRelease {
  platform: AppPlatform;
  version: string;
  force: boolean;
  updatedAt: string;
}

// App Store Connect app id 6846372370 ("IMEGO – IMEI Phone Check"); APP_STORE_URL overrides it.
const APP_STORE_DEFAULT = "https://apps.apple.com/app/id6846372370";

function storeUrl(platform: AppPlatform): string | null {
  if (platform === "android") return PLAY_STORE_URL;
  const url = process.env.APP_STORE_URL?.trim() || APP_STORE_DEFAULT;
  return /^https:\/\/apps\.apple\.com\//.test(url) ? url : null;
}

function toInfo(r: StoredAppRelease | undefined): AppReleaseInfo | null {
  return r ? { version: r.version, force: r.force, storeUrl: storeUrl(r.platform), updatedAt: r.updatedAt } : null;
}

export async function getAppReleases(): Promise<AppReleases> {
  const { data } = await withDb<StoredAppRelease[]>(
    async () =>
      (await prisma.appRelease.findMany()).map((r) => ({
        platform: r.platform as AppPlatform,
        version: r.version,
        force: r.force,
        updatedAt: r.updatedAt.toISOString(),
      })),
    (db) => ({ result: db.appReleases ?? [] }),
  );
  return {
    android: toInfo(data.find((r) => r.platform === "android")),
    ios: toInfo(data.find((r) => r.platform === "ios")),
  };
}

export async function setAppRelease(platform: AppPlatform, version: string, force: boolean): Promise<void> {
  await withDb<void>(
    async () => {
      await prisma.appRelease.upsert({ where: { platform }, create: { platform, version, force }, update: { version, force } });
    },
    (db) => {
      const row: StoredAppRelease = { platform, version, force, updatedAt: new Date().toISOString() };
      db.appReleases = [...(db.appReleases ?? []).filter((r) => r.platform !== platform), row];
      return { result: undefined, dirty: true };
    },
  );
}
