/**
 * A store's Instagram Direct inside the panel (Instagram API with Instagram Login). Off until the platform's Meta app is
 * in the env: INSTAGRAM_APP_ID, INSTAGRAM_APP_SECRET, INSTAGRAM_VERIFY_TOKEN. PostgreSQL only, like the shop.
 */
import crypto from "crypto";
import { SignJWT, jwtVerify } from "jose";
import { notifyStoreOwners } from "./notices";
import { prisma } from "./prisma";
import { ShopError } from "./shop";

const API = "https://graph.instagram.com";
const VERSION = "v27.0";
const SCOPES = "instagram_business_basic,instagram_business_manage_messages";
const TIMEOUT_MS = 10_000;
const DAY_MS = 24 * 60 * 60 * 1000;
const REPLY_WINDOW_MS = DAY_MS;
const REFRESH_BEFORE_MS = 20 * DAY_MS;
const MAX_BYTES = 1000; // Instagram's limit for one message
const MAX_THREADS = 200;
const MAX_MESSAGES = 200;

export interface InstagramConfig {
  appId: string;
  appSecret: string;
  verifyToken: string;
}

export function instagramConfig(): InstagramConfig | null {
  const [appId, appSecret, verifyToken] = ["INSTAGRAM_APP_ID", "INSTAGRAM_APP_SECRET", "INSTAGRAM_VERIFY_TOKEN"].map((k) => process.env[k]?.trim() ?? "");
  return appId && appSecret && verifyToken ? { appId, appSecret, verifyToken } : null;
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

async function call(url: string, init: RequestInit = {}): Promise<Record<string, unknown>> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  const error = json.error as { message?: string; code?: number } | undefined;
  // The URL may hold a token: only Instagram's own words go to the log.
  if (!res.ok || error) throw new InstagramError(error?.message ?? String(json.error_message ?? `HTTP ${res.status}`), error?.code ?? null);
  // Meta's docs show some answers wrapped as { data: [ {…} ] } and some not.
  return Array.isArray(json.data) ? ((json.data[0] ?? {}) as Record<string, unknown>) : json;
}

const get = (path: string, params: Record<string, string>) => call(`${API}/${path}?${new URLSearchParams(params)}`);

// ─── Connecting an account ────────────────────────────────────────────────────

const stateKey = () => new TextEncoder().encode(`instagram-state:${requireConfig().appSecret}`);

export async function authorizeUrl(who: { storeId: string; userId: string }, redirectUri: string): Promise<string> {
  const state = await new SignJWT(who).setProtectedHeader({ alg: "HS256" }).setExpirationTime("10m").sign(stateKey());
  return `https://www.instagram.com/oauth/authorize?${new URLSearchParams({
    client_id: requireConfig().appId, redirect_uri: redirectUri, response_type: "code", scope: SCOPES, state,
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
  const short = await call("https://api.instagram.com/oauth/access_token", {
    method: "POST",
    body: new URLSearchParams({ client_id: appId, client_secret: appSecret, grant_type: "authorization_code", redirect_uri: redirectUri, code }),
  });
  const long = await get("access_token", { grant_type: "ig_exchange_token", client_secret: appSecret, access_token: String(short.access_token) });
  const accessToken = String(long.access_token);
  // `user_id` is the number webhooks use for this account; `id` is a different, app-scoped one.
  const me = await get(`${VERSION}/me`, { fields: "user_id,username", access_token: accessToken });
  const igUserId = String(me.user_id ?? "");
  if (!igUserId) throw new Error("Instagram returned no user_id");

  const [mine, theirs] = await Promise.all([
    prisma.instagramAccount.findUnique({ where: { storeId } }),
    prisma.instagramAccount.findUnique({ where: { igUserId } }),
  ]);
  if (theirs && theirs.storeId !== storeId) throw new ShopError("Bu Instagram akkaunt boshqa do'konga ulangan");
  if (mine && mine.igUserId !== igUserId) throw new ShopError("Avval ulangan akkauntni uzing");
  await call(`${API}/${VERSION}/${igUserId}/subscribed_apps?${new URLSearchParams({ subscribed_fields: "messages", access_token: accessToken })}`, { method: "POST" });
  const data = { username: String(me.username ?? ""), token: sealToken(accessToken), tokenExpiresAt: new Date(Date.now() + Number(long.expires_in) * 1000), tokenCheckedAt: new Date() };
  await prisma.instagramAccount.upsert({ where: { storeId }, create: { ...data, storeId, igUserId }, update: data });
}

/** Forgets the account, its token and every stored conversation. */
export async function disconnectAccount(storeId: string): Promise<void> {
  await prisma.instagramAccount.deleteMany({ where: { storeId } });
}

/** Timer job: a token lives 60 days and can only be renewed while it is still valid. Tried once a day for each account. */
export async function refreshInstagramTokens(now = Date.now()): Promise<void> {
  if (!instagramConfig()) return;
  const due = await prisma.instagramAccount.findMany({
    where: { tokenExpiresAt: { gt: new Date(now), lt: new Date(now + REFRESH_BEFORE_MS) }, tokenCheckedAt: { lt: new Date(now - DAY_MS) } },
  });
  for (const account of due) {
    try {
      const fresh = await get("refresh_access_token", { grant_type: "ig_refresh_token", access_token: openToken(account.token) });
      await prisma.instagramAccount.updateMany({
        where: { id: account.id },
        data: { token: sealToken(String(fresh.access_token)), tokenExpiresAt: new Date(now + Number(fresh.expires_in) * 1000), tokenCheckedAt: new Date(now) },
      });
    } catch (err) {
      console.error("[instagram] refresh", account.id, err instanceof Error ? err.message : err);
      await prisma.instagramAccount.updateMany({ where: { id: account.id }, data: { tokenCheckedAt: new Date(now) } });
    }
  }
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

  const name = thread.name ?? (await loadProfile(thread.id, peer, account.token));
  if (isFirstUnread) {
    void notifyStoreOwners(account.storeId, `💬 Instagram: ${name ?? "yangi mijoz"}\n${text.slice(0, 300)}\n\nJavob: panelda "Mijozlar" sahifasi.`).catch((err) =>
      console.error("[instagram] notify", err)
    );
  }
}

/** Instagram tells who wrote only after they have written. A failure leaves the thread nameless until the next message. */
async function loadProfile(threadId: string, igsid: string, token: string): Promise<string | null> {
  try {
    const p = await get(`${VERSION}/${igsid}`, { fields: "name,username", access_token: openToken(token) });
    const username = p.username ? String(p.username) : null;
    const name = p.name ? String(p.name) : username;
    if (name) await prisma.instagramThread.updateMany({ where: { id: threadId }, data: { name, username } });
    return name;
  } catch (err) {
    console.error("[instagram] profile", err instanceof Error ? err.message : err);
    return null;
  }
}

// ─── The panel ────────────────────────────────────────────────────────────────

export async function inboxState(storeId: string) {
  if (!instagramConfig()) return { isConfigured: false, account: null, threads: [] };
  const account = await prisma.instagramAccount.findUnique({ where: { storeId }, include: { threads: { orderBy: { lastAt: "desc" }, take: MAX_THREADS } } });
  return {
    isConfigured: true,
    account: account && { username: account.username, isExpired: account.tokenExpiresAt.getTime() < Date.now() },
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
    sent = await call(`${API}/${VERSION}/${thread.account.igUserId}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${openToken(thread.account.token)}` },
      body: JSON.stringify({ recipient: { id: thread.igsid }, message: { text } }),
    });
  } catch (err) {
    console.error("[instagram] send", err instanceof Error ? err.message : err);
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
