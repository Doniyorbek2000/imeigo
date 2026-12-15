/** Store-app versions, shared by the server and the in-app update prompt (no server imports here). */

export type AppPlatform = "android" | "ios";
export const APP_PLATFORMS: AppPlatform[] = ["android", "ios"];

export interface AppReleaseInfo {
  version: string;
  force: boolean;
  /** Where the update button goes; null when the store link is not configured (iOS before APP_STORE_URL is set). */
  storeUrl: string | null;
  updatedAt: string;
}

export type AppReleases = Record<AppPlatform, AppReleaseInfo | null>;

const VERSION = /^\d{1,4}(\.\d{1,4}){0,3}$/;

export function isAppVersion(v: unknown): v is string {
  return typeof v === "string" && VERSION.test(v);
}

/** Numeric dotted compare: "1.10" > "1.9", "1.3" == "1.3.0", "1.4-dev" == "1.4". Negative when a < b. */
export function compareVersions(a: string, b: string): number {
  // parseInt reads the leading digits, so a build suffix ("4-dev") doesn't turn the part into 0.
  const pa = a.split(".").map((p) => parseInt(p, 10));
  const pb = b.split(".").map((p) => parseInt(p, 10));
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d !== 0) return d;
  }
  return 0;
}
