/**
 * The bot's bridge to the NasiyaGuard MDM app (separate Next app and DB): POST {MDM_INTERNAL_URL}/api/bot,
 * authenticated by the shared MDM_BOT_SECRET. The MDM side re-checks that the chat owns what it touches.
 */

export type MdmRole = "STORE_ADMIN" | "SUPER_ADMIN";
export type MdmCommand = "LOCK" | "UNLOCK" | "SEND_REMINDER";

export interface MdmIdentity {
  role: MdmRole;
  email: string;
  storeName: string | null;
  isVerified: boolean;
}

export interface MdmDebtor {
  id: string;
  model: string;
  customerName: string;
  customerPhone: string;
  imei: string;
  status: "ACTIVE" | "WARNING" | "LOCKED" | "PAID_OFF";
  debt: number;
  overdue: number;
  overdueCount: number;
}

export interface MdmStoreStats {
  devices: number;
  active: number;
  warning: number;
  locked: number;
  outstanding: number;
}

export interface MdmPendingStore {
  id: string;
  name: string;
  ownerName: string;
  phone: string;
  city: string;
}

export interface MdmAdminStats {
  totalStores: number;
  verifiedStores: number;
  totalDevices: number;
  lockedDevices: number;
  pendingStores: MdmPendingStore[];
}

type Actions = {
  link: { req: { token: string }; res: { identity: MdmIdentity | null } };
  me: { req: Record<string, never>; res: { identity: MdmIdentity | null } };
  unlink: { req: Record<string, never>; res: { ok: true } };
  debtors: { req: Record<string, never>; res: { debtors: MdmDebtor[] } };
  command: { req: { deviceId: string; command: MdmCommand }; res: { ok: boolean; error?: string } };
  pay: { req: { deviceId: string }; res: { ok: boolean; amount?: number; error?: string } };
  stats: { req: Record<string, never>; res: { store?: MdmStoreStats; admin?: MdmAdminStats } };
  verify: { req: { storeId: string }; res: { ok: boolean; name?: string } };
  "web-verify": { req: { verified: boolean }; res: { ok: boolean } };
};

/** A linked Telegram chat, or a web store account whose MDM login was made through /api/auth/sso. */
export type MdmActor = string | { webUserId: string };

export const MDM_LINK_PREFIX = "m_";
const TIMEOUT_MS = 8000;

export function isMdmBridgeConfigured(): boolean {
  return Boolean(process.env.MDM_BOT_SECRET?.trim());
}

/** Null when the bridge is off or the MDM app did not answer; callers show a "try later" message. */
export async function mdmCall<A extends keyof Actions>(action: A, actor: MdmActor, req: Actions[A]["req"]): Promise<Actions[A]["res"] | null> {
  const secret = process.env.MDM_BOT_SECRET?.trim();
  if (!secret) return null;
  const base = (process.env.MDM_INTERNAL_URL || "http://127.0.0.1:3031/mdm").replace(/\/$/, "");
  try {
    const res = await fetch(`${base}/api/bot`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-bot-secret": secret },
      body: JSON.stringify({ action, ...(typeof actor === "string" ? { chatId: actor } : actor), ...req }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    if (!res.ok) {
      // 404 = this store has not opened its installment panel yet: normal, not an error.
      if (res.status !== 404) console.error("[mdm-bridge]", action, res.status);
      return null;
    }
    return (await res.json()) as Actions[A]["res"];
  } catch (err) {
    console.error("[mdm-bridge]", action, err instanceof Error ? err.message : err);
    return null;
  }
}
