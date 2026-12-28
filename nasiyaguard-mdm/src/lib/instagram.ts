/**
 * A store's Instagram Direct inside the panel (Instagram API with Unified Login). Off until the platform's Meta app is
 * in the env: INSTAGRAM_APP_ID and INSTAGRAM_APP_SECRET (the Meta app's own), INSTAGRAM_CONFIG_ID (its login
 * configuration) and INSTAGRAM_VERIFY_TOKEN. PostgreSQL only, like the shop.
 */
import crypto from "crypto";
import { SignJWT, jwtVerify } from "jose";
import { notifyStoreOwners } from "./notices";
import { prisma } from "./prisma";
import { ShopError } from "./shop";

const VERSION = "v27.0";
const API = `https://graph.facebook.com/${VERSION}`;
const TIMEOUT_MS = 10_000;
const REPLY_WINDOW_MS = 24 * 60 * 60 * 1000;
const MAX_BYTES = 1000; // Instagram's limit for one message
const MAX_THREADS = 200;
const MAX_MESSAGES = 200;

export interface InstagramConfig {
  appId: string;
  appSecret: string;
  configId: string;
  verifyToken: string;
}

export function instagramConfig(): InstagramConfig | null {
  const [appId, appSecret, configId, verifyToken] = ["APP_ID", "APP_SECRET", "CONFIG_ID", "VERIFY_TOKEN"].map((k) => process.env[`INSTAGRAM_${k}`]?.trim() ?? "");
  return appId && appSecret && configId && verifyToken ? { appId, appSecret, configId, verifyToken } : null;
}

function requireConfig(): InstagramConfig {
  const config = instagramConfig();
  if (!config) throw new ShopError("Instagram hali yoqilmagan");
  return config;
}

// ─── Token at rest ────────────────────────────────────────────────────────────

const tokenKey = () => crypto.createHash("sha256").update(`instagram-token:${requireConfig().appSecret}`).digest();

export function sealToken(token: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", tokenKey(), iv);
  const body = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
}

export function openToken(sealed: string): string {
  const raw = Buffer.from(sealed, "base64");
  const decipher = crypto.createDecipheriv("aes-256-gcm", tokenKey(), raw.subarray(0, 12));
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
}

// ─── Calls to Instagram ───────────────────────────────────────────────────────

class InstagramError extends Error {
  constructor(message: string, readonly code: number | null) {
    super(message);
  }
}
const TOKEN_ERROR = 190;
const MESSAGES_OFF_ERROR = 200;

async function call(url: string, init: RequestInit = {}): Promise<Record<string, unknown>> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  const error = json.error as { message?: string; code?: number } | undefined;
  // The URL may hold a token: only Instagram's own words go to the log.
  if (!res.ok || error) throw new InstagramError(error?.message ?? `HTTP ${res.status}`, error?.code ?? null);
  return json;
}

const get = (path: string, params: Record<string, string>) => call(`${API}/${path}?${new URLSearchParams(params)}`);

// ─── Connecting an account ────────────────────────────────────────────────────

const stateKey = () => new TextEncoder().encode(`instagram-state:${requireConfig().appSecret}`);

export async function authorizeUrl(who: { storeId: string; userId: string }, redirectUri: string): Promise<string> {
  const state = await new SignJWT(who).setProtectedHeader({ alg: "HS256" }).setExpirationTime("10m").sign(stateKey());
  const { appId, configId } = requireConfig();
  // prompt=login: without it a browser signed in to Facebook never offers the Instagram login.
  return `https://www.facebook.com/dialog/oauth?${new URLSearchParams({
    client_id: appId, config_id: configId, redirect_uri: redirectUri, response_type: "code", override_default_response_type: "true", prompt: "login", state,
  })}`;
}

/** The state must have been made for the same signed-in person, so nobody can plant their account in another store. */
export async function isOwnState(state: string, who: { storeId: string; userId: string }): Promise<boolean> {
  try {
    const { payload } = await jwtVerify(state, stateKey());
    return payload.storeId === who.storeId && payload.userId === who.userId;
  } catch {
    return false;
  }
}

export async function connectAccount(storeId: string, code: string, redirectUri: string): Promise<void> {
  const { appId, appSecret } = requireConfig();
  const granted = await get("oauth/access_token", { client_id: appId, client_secret: appSecret, redirect_uri: redirectUri, code });
  const token = String(granted.access_token);
  const shared = (await get("me/assigned_instagram_accounts", { fields: "id,username", access_token: token })).data as { id: string; username?: string }[] | undefined;
  const mine = await prisma.instagramAccount.findUnique({ where: { storeId } });
  // One token covers every account the person ticked; a store has one.
  const chosen = shared?.find((a) => a.id === mine?.igUserId) ?? (shared?.length === 1 ? shared[0] : undefined);
  if (!chosen) throw new ConnectError(shared?.length ? "many" : "none");
  if (mine && mine.igUserId !== chosen.id) throw new ConnectError("taken");
  const theirs = await prisma.instagramAccount.findUnique({ where: { igUserId: chosen.id } });
  if (theirs && theirs.storeId !== storeId) throw new ConnectError("taken");
  await call(`${API}/${chosen.id}/subscribed_apps`, { method: "POST", body: new URLSearchParams({ subscribed_fields: "messages", access_token: token }) });
  const data = { username: chosen.username ?? "", token: sealToken(token), isBroken: false };
  await prisma.instagramAccount.upsert({ where: { storeId }, create: { ...data, storeId, igUserId: chosen.id }, update: data });
}

/** Why an account was not connected; the panel has a sentence for each. */
export class ConnectError extends Error {
  constructor(readonly reason: "none" | "many" | "taken") {
    super(reason);
  }
}

/** Forgets the account, its token and every stored conversation. */
export async function disconnectAccount(storeId: string): Promise<void> {
  const account = await prisma.instagramAccount.findUnique({ where: { storeId } });
  if (!account) return;
  await prisma.instagramAccount.delete({ where: { id: account.id } });
  // Best effort: a token that no longer works cannot unsubscribe, and messages for an unknown account are ignored anyway.
  await call(`${API}/${account.igUserId}/subscribed_apps?${new URLSearchParams({ access_token: openToken(account.token) })}`, { method: "DELETE" }).catch((err) =>
    console.error("[instagram] unsubscribe", err instanceof Error ? err.message : err)
  );
}

/** The client removed the app or moved the account to another portfolio: only connecting again helps. */
async function markBroken(accountId: string, err: unknown): Promise<void> {
  if (err instanceof InstagramError && err.code === TOKEN_ERROR) await prisma.instagramAccount.updateMany({ where: { id: accountId }, data: { isBroken: true } });
}

// ─── Incoming messages ────────────────────────────────────────────────────────

export function isSignedByMeta(rawBody: string, header: string | null): boolean {
  const config = instagramConfig();
  if (!config || !header) return false;
  const expected = Buffer.from(`sha256=${crypto.createHmac("sha256", config.appSecret).update(rawBody, "utf8").digest("hex")}`);
  const given = Buffer.from(header);
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

interface Incoming {
  sender?: { id?: string };
  recipient?: { id?: string };
  timestamp?: number;
  message?: { mid?: string; text?: string; is_echo?: boolean; is_deleted?: boolean; attachments?: unknown[] };
}

/** Saves the messages of one webhook call. Meta repeats calls, so a message id already stored changes nothing. */
export async function receiveWebhook(payload: unknown): Promise<void> {
  const { object, entry } = (payload ?? {}) as { object?: string; entry?: { id?: string; messaging?: Incoming[] }[] };
  if (object !== "instagram" || !Array.isArray(entry)) return;
  for (const { id, messaging } of entry) {
    const account = id ? await prisma.instagramAccount.findUnique({ where: { igUserId: String(id) } }) : null;
    if (!account || !Array.isArray(messaging)) continue;
    for (const event of messaging) await receiveMessage(account, event);
  }
}

async function receiveMessage(account: { id: string; storeId: string; token: string }, event: Incoming): Promise<void> {
  const { message } = event;
  const isOut = message?.is_echo === true;
  const peer = isOut ? event.recipient?.id : event.sender?.id;
  if (!message?.mid || !peer) return;
  if (message.is_deleted) {
    await prisma.instagramMessage.updateMany({ where: { id: message.mid, thread: { accountId: account.id } }, data: { text: "Xabar o'chirilgan" } });
    return;
  }
  const text = message.text || (message.attachments?.length ? "[Rasm, video yoki fayl: Instagram'da oching]" : "");
  if (!text) return;
  const at = new Date(Number(event.timestamp) || Date.now());

  const { thread, isFirstUnread } = await prisma.$transaction(async (tx) => {
    const key = { accountId_igsid: { accountId: account.id, igsid: peer } };
    // Not an upsert: two calls with a customer's first messages would race, and one would fail.
    await tx.instagramThread.createMany({ data: [{ accountId: account.id, igsid: peer, lastAt: at }], skipDuplicates: true });
    const thread = await tx.instagramThread.findUniqueOrThrow({ where: key });
    const { count } = await tx.instagramMessage.createMany({ data: [{ id: message.mid!, threadId: thread.id, isOut, text, createdAt: at }], skipDuplicates: true });
    if (count === 0) return { thread, isFirstUnread: false };
    const updated = await tx.instagramThread.update({ where: { id: thread.id }, data: isOut ? { unread: 0 } : { unread: { increment: 1 } } });
    // Calls may come out of order: only a newer message moves the times and the preview.
    await tx.instagramThread.updateMany({ where: { id: thread.id, lastAt: { lte: at } }, data: { lastAt: at, lastText: text } });
    if (!isOut) await tx.instagramThread.updateMany({ where: { id: thread.id, OR: [{ lastInAt: null }, { lastInAt: { lt: at } }] }, data: { lastInAt: at } });
    return { thread, isFirstUnread: !isOut && updated.unread === 1 };
  });

  const name = thread.name ?? (await loadProfile(thread.id, peer, account));
  if (isFirstUnread) {
    void notifyStoreOwners(account.storeId, `💬 Instagram: ${name ?? "yangi mijoz"}\n${text.slice(0, 300)}\n\nJavob: panelda "Mijozlar" sahifasi.`).catch((err) =>
      console.error("[instagram] notify", err)
    );
  }
}

/** Instagram tells who wrote only after they have written. A failure leaves the thread nameless until the next message. */
async function loadProfile(threadId: string, igsid: string, account: { id: string; token: string }): Promise<string | null> {
  try {
    const p = await get(igsid, { fields: "name,username", access_token: openToken(account.token) });
    const username = p.username ? String(p.username) : null;
    const name = p.name ? String(p.name) : username;
    if (name) await prisma.instagramThread.updateMany({ where: { id: threadId }, data: { name, username } });
    return name;
  } catch (err) {
    console.error("[instagram] profile", err instanceof Error ? err.message : err);
    await markBroken(account.id, err);
    return null;
  }
}

// ─── The panel ────────────────────────────────────────────────────────────────

export async function inboxState(storeId: string) {
  if (!instagramConfig()) return { isConfigured: false, account: null, threads: [] };
  const account = await prisma.instagramAccount.findUnique({ where: { storeId }, include: { threads: { orderBy: { lastAt: "desc" }, take: MAX_THREADS } } });
  return {
    isConfigured: true,
    account: account && { username: account.username, isBroken: account.isBroken },
    threads: (account?.threads ?? []).map((t) => ({ id: t.id, name: t.name ?? "Instagram mijozi", username: t.username, lastText: t.lastText, lastAt: t.lastAt.toISOString(), unread: t.unread })),
  };
}

export type InboxState = Awaited<ReturnType<typeof inboxState>>;

const ownThread = (storeId: string, id: string) => prisma.instagramThread.findFirst({ where: { id, account: { storeId } }, include: { account: true } });

/** The latest messages, oldest first; opening a conversation marks it read. */
export async function openThread(storeId: string, id: string, now = Date.now()) {
  const thread = await ownThread(storeId, id);
  if (!thread) throw new ShopError("Yozishma topilmadi");
  const messages = await prisma.instagramMessage.findMany({ where: { threadId: id }, orderBy: { createdAt: "desc" }, take: MAX_MESSAGES });
  // Only what was just read: a message that arrives in between stays unread.
  if (thread.unread > 0) await prisma.instagramThread.updateMany({ where: { id, unread: thread.unread }, data: { unread: 0 } });
  return {
    canReply: thread.lastInAt !== null && now - thread.lastInAt.getTime() < REPLY_WINDOW_MS,
    messages: messages.reverse().map((m) => ({ id: m.id, isOut: m.isOut, text: m.text, author: m.author, createdAt: m.createdAt.toISOString() })),
  };
}

export type OpenThread = Awaited<ReturnType<typeof openThread>>;

export async function reply(storeId: string, id: string, text: string, author: string, now = Date.now()): Promise<void> {
  if (Buffer.byteLength(text, "utf8") > MAX_BYTES) throw new ShopError("Xabar juda uzun, uni ikkiga bo'ling");
  const thread = await ownThread(storeId, id);
  if (!thread) throw new ShopError("Yozishma topilmadi");
  if (!thread.lastInAt || now - thread.lastInAt.getTime() >= REPLY_WINDOW_MS) {
    throw new ShopError("Mijoz yozganiga 24 soatdan oshgan, Instagram bu yerdan javobga ruxsat bermaydi. Instagram ilovasida yozing");
  }
  let sent: Record<string, unknown>;
  try {
    sent = await call(`${API}/${thread.account.igUserId}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${openToken(thread.account.token)}` },
      body: JSON.stringify({ recipient: { id: thread.igsid }, message: { text } }),
    });
  } catch (err) {
    console.error("[instagram] send", err instanceof Error ? err.message : err);
    await markBroken(thread.account.id, err);
    if (err instanceof InstagramError && err.code === MESSAGES_OFF_ERROR) {
      throw new ShopError("Instagram xabarlarga ruxsat bermadi. Instagram ilovasi sozlamalarida xabarlarga kirishni (Allow access to messages) yoqing");
    }
    if (err instanceof InstagramError && err.code === TOKEN_ERROR) throw new ShopError("Instagram ulanishi uzilgan. Akkauntni qayta ulang");
    throw new ShopError("Instagram xabarni qabul qilmadi. Birozdan keyin qayta urinib ko'ring");
  }
  const at = new Date(now);
  const mid = String(sent.message_id);
  // Meta also echoes this message to the webhook, sometimes before we get here.
  await prisma.$transaction([
    prisma.instagramMessage.createMany({ data: [{ id: mid, threadId: id, isOut: true, text, createdAt: at }], skipDuplicates: true }),
    prisma.instagramMessage.update({ where: { id: mid }, data: { author } }),
    prisma.instagramThread.update({ where: { id }, data: { unread: 0, lastAt: at, lastText: text } }),
  ]);
}
