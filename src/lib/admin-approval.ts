import crypto from "crypto";
import { InlineKeyboard } from "grammy";
import { botApi } from "./partner-alerts";
import { adminChatIds } from "./telegram/accounts";

/**
 * Second factor for admin sign-in: a correct password only opens a request, and an admin Telegram chat
 * must tap "Ruxsat berish" before a session is issued. The browser holds one random key (to poll),
 * the Telegram button another, so neither side can finish the other's half.
 */

export type ApprovalStatus = "PENDING" | "APPROVED" | "DENIED" | "EXPIRED";

export const APPROVAL_TTL_MS = 3 * 60 * 1000;
const KEY_RE = /^[\w-]{22}$/;

/** Which app's sign-in this is: a web request can't be redeemed through the MDM bridge, or the reverse. */
export type ApprovalPanel = "web" | "mdm";

interface Challenge {
  panel: ApprovalPanel;
  approveKey: string;
  status: "PENDING" | "APPROVED" | "DENIED";
  createdAt: number;
  payload: unknown;
}

// shortcut: in-memory, fine for the single pm2 instance (like the bot's pending inputs); move to the DB if scaled out.
const byBrowserKey = new Map<string, Challenge>();
const browserKeyByApproveKey = new Map<string, string>();

const newKey = () => crypto.randomBytes(16).toString("base64url");

function sweep(now: number): void {
  for (const [browserKey, c] of byBrowserKey) {
    if (now - c.createdAt > APPROVAL_TTL_MS) {
      byBrowserKey.delete(browserKey);
      browserKeyByApproveKey.delete(c.approveKey);
    }
  }
}

/** Opens a request; the payload comes back once, to whoever holds browserKey, after approval. */
export function createApproval(panel: ApprovalPanel, payload: unknown, now = Date.now()): { browserKey: string; approveKey: string } {
  sweep(now);
  const browserKey = newKey();
  const approveKey = newKey();
  byBrowserKey.set(browserKey, { panel, approveKey, status: "PENDING", createdAt: now, payload });
  browserKeyByApproveKey.set(approveKey, browserKey);
  return { browserKey, approveKey };
}

/** The Telegram tap. Null when the request is unknown, expired or already decided (first tap wins). */
export function decideApproval(approveKey: string, approve: boolean, now = Date.now()): "APPROVED" | "DENIED" | null {
  const browserKey = browserKeyByApproveKey.get(approveKey);
  const c = browserKey ? byBrowserKey.get(browserKey) : undefined;
  if (!c || c.status !== "PENDING" || now - c.createdAt > APPROVAL_TTL_MS) return null;
  c.status = approve ? "APPROVED" : "DENIED";
  return c.status;
}

/** The browser's poll. An approved payload is handed out once, then the request is gone. */
export function readApproval(panel: ApprovalPanel, browserKey: string, now = Date.now()): { status: ApprovalStatus; payload?: unknown } {
  const c = KEY_RE.test(browserKey) ? byBrowserKey.get(browserKey) : undefined;
  if (!c || c.panel !== panel || now - c.createdAt > APPROVAL_TTL_MS) return { status: "EXPIRED" };
  if (c.status === "PENDING") return { status: "PENDING" };
  byBrowserKey.delete(browserKey);
  browserKeyByApproveKey.delete(c.approveKey);
  return c.status === "APPROVED" ? { status: "APPROVED", payload: c.payload } : { status: "DENIED" };
}

export interface ApprovalRequest {
  panel: ApprovalPanel;
  login: string;
  ip: string;
  userAgent: string;
}

const PANEL_NAME: Record<ApprovalPanel, string> = { web: "Sayt admin paneli", mdm: "MDM super admin" };

/** Sends the request to every admin chat. Null when no chat got it: the caller must refuse the sign-in. */
export async function requestAdminApproval(req: ApprovalRequest, payload: unknown): Promise<string | null> {
  const api = botApi();
  const chats = await adminChatIds();
  if (!api || chats.length === 0) return null;
  const { browserKey, approveKey } = createApproval(req.panel, payload);
  const text = [
    "🔐 Admin panelga kirish so'rovi",
    `Panel: ${PANEL_NAME[req.panel]}`,
    `Login: ${req.login}`,
    `IP: ${req.ip}`,
    `Qurilma: ${req.userAgent.slice(0, 160) || "noma'lum"}`,
    `Vaqt: ${new Date().toLocaleString("ru-RU", { timeZone: "Asia/Tashkent" })}`,
    "",
    "Bu siz bo'lsangiz «Ruxsat berish»ni bosing. So'rov 3 daqiqada eskiradi.",
  ].join("\n");
  const keyboard = new InlineKeyboard().text("✅ Ruxsat berish", `a2f:ok:${approveKey}`).text("❌ Rad etish", `a2f:no:${approveKey}`);
  const sent = await Promise.all(
    chats.map((chatId) =>
      api.sendMessage(chatId, text, { reply_markup: keyboard }).then(
        () => true,
        (err) => {
          console.error("[admin-approval] send failed", chatId, err instanceof Error ? err.message : err);
          return false;
        },
      ),
    ),
  );
  if (sent.includes(true)) return browserKey;
  decideApproval(approveKey, false);
  return null;
}
