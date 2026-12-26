import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  findMdmIdentity,
  findMdmIdentityByWebUser,
  linkMdmChat,
  listDebtors,
  payNextDue,
  storeStats,
  superAdminStats,
  unlinkMdmChat,
  type BotIdentity,
} from "@/lib/bot-bridge";
import { buyerInstallments } from "@/lib/buyer";
import { contractsForPhone, signContract } from "@/lib/contract";
import { pushCommand } from "@/lib/push";
import { findDeviceById, issueCommand, updateStore, type MdmCommandType } from "@/lib/store";

const BOT_COMMANDS: MdmCommandType[] = ["LOCK", "UNLOCK", "SEND_REMINDER"];
const ID_RE = /^[\w-]{1,64}$/;

/** Constant-time check of the shared secret; the bridge is off when MDM_BOT_SECRET is unset. */
function isAuthorized(req: NextRequest): boolean {
  const secret = process.env.MDM_BOT_SECRET?.trim();
  if (!secret) return false;
  // Byte lengths, not string lengths: a multibyte header of equal char length would make timingSafeEqual throw.
  const given = Buffer.from(req.headers.get("x-bot-secret") ?? "");
  const expected = Buffer.from(secret);
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

/**
 * Internal bridge for the Telegram bot (it runs in the IMEI web app). Every action names the chat;
 * the chat's linked panel user decides what it may see or change, exactly like a panel session.
 */
export async function POST(req: NextRequest) {
  if (!isAuthorized(req)) return bad("Forbidden", 403);
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const action = typeof body?.action === "string" ? body.action : "";
  const chatId = typeof body?.chatId === "string" && /^-?\d{1,20}$/.test(body.chatId) ? body.chatId : null;
  // One store account: the web app may instead name the store by its web User.id (linked through /api/auth/sso).
  const webUserId = typeof body?.webUserId === "string" && ID_RE.test(body.webUserId) ? body.webUserId : null;
  if (!chatId && webUserId) return handleWebUser(action, webUserId, body ?? {});
  // A buyer signed in to the web app: it vouches for the number (SMS-checked) and sees only that number's debts.
  if (action === "buyer" || action === "contracts" || action === "sign") {
    const phone = typeof body?.buyerPhone === "string" && /^\+998\d{9}$/.test(body.buyerPhone) ? body.buyerPhone : null;
    if (!phone) return bad("buyerPhone");
    const text = (key: string) => (typeof body?.[key] === "string" ? (body[key] as string) : "");
    try {
      if (action === "contracts") return NextResponse.json({ contracts: await contractsForPhone(phone) });
      if (action === "sign") {
        const ok = await signContract({ id: text("contractId"), phone, textHash: text("textHash"), ip: text("ip"), userAgent: text("userAgent") });
        return NextResponse.json({ ok });
      }
      return NextResponse.json({ installments: await buyerInstallments(phone) });
    } catch (err) {
      console.error("[api/bot]", action, err);
      return bad("Server xatosi", 500);
    }
  }
  if (!chatId) return bad("chatId");

  try {
    if (action === "link") {
      const token = typeof body?.token === "string" ? body.token : "";
      return NextResponse.json({ identity: publicIdentity(await linkMdmChat(token, chatId)) });
    }
    if (action === "unlink") {
      await unlinkMdmChat(chatId);
      return NextResponse.json({ ok: true });
    }

    const who = await findMdmIdentity(chatId);
    if (action === "me") return NextResponse.json({ identity: publicIdentity(who) });
    if (!who) return bad("NOT_LINKED", 404);
    return await handleAction(action, who, body ?? {});
  } catch (err) {
    console.error("[api/bot]", action, err);
    return bad("Server xatosi", 500);
  }
}

/** A chat's actions for the MDM login of a web store account, plus the web admin's verification decision. */
async function handleWebUser(action: string, webUserId: string, body: Record<string, unknown>) {
  try {
    const who = await findMdmIdentityByWebUser(webUserId);
    if (action === "me") return NextResponse.json({ identity: publicIdentity(who) });
    if (!who) return bad("NOT_LINKED", 404);
    // Web store accounts are STORE_ADMIN logins only (web-sso.ts); never the super admin's actions.
    if (who.role !== "STORE_ADMIN" || !who.storeId || action === "verify") return bad("Forbidden", 403);
    if (action === "web-verify") {
      const store = await updateStore(who.storeId, { isVerified: body.verified === true });
      return NextResponse.json({ ok: Boolean(store) });
    }
    return await handleAction(action, who, body);
  } catch (err) {
    console.error("[api/bot] web", action, err);
    return bad("Server xatosi", 500);
  }
}

async function handleAction(action: string, who: BotIdentity, body: Record<string, unknown>) {
  // The bot has no per-role limits, so store staff work in the panel only.
  if (who.role !== "STORE_ADMIN" && who.role !== "SUPER_ADMIN") return bad("Forbidden", 403);
  const deviceId = typeof body.deviceId === "string" && ID_RE.test(body.deviceId) ? body.deviceId : null;

  if (action === "stats") {
    if (who.role === "SUPER_ADMIN") return NextResponse.json({ admin: await superAdminStats() });
    if (!who.storeId) return bad("NO_STORE", 403);
    return NextResponse.json({ store: await storeStats(who.storeId) });
  }
  if (action === "verify") {
    const storeId = typeof body.storeId === "string" && ID_RE.test(body.storeId) ? body.storeId : null;
    if (who.role !== "SUPER_ADMIN") return bad("Forbidden", 403);
    if (!storeId) return bad("storeId");
    const store = await updateStore(storeId, { isVerified: true });
    return NextResponse.json({ ok: Boolean(store), name: store?.name });
  }

  if (!who.storeId) return bad("NO_STORE", 403);
  if (action === "debtors") return NextResponse.json({ debtors: await listDebtors(who.storeId) });
  if (!deviceId) return bad("deviceId");

  if (action === "pay") return NextResponse.json(await payNextDue(who.storeId, deviceId));
  if (action === "command") {
    const command = body.command as MdmCommandType;
    if (!BOT_COMMANDS.includes(command)) return bad("command");
    // A store may only command its own devices.
    const device = await findDeviceById(deviceId);
    if (!device || device.storeId !== who.storeId) return NextResponse.json({ ok: false, error: "NOT_FOUND" });
    const log = await issueCommand({ deviceId, command, issuedBy: `telegram:${who.email}` });
    if (log) {
      void pushCommand(device, command, log.id).catch((err) => console.error("[api/bot] push failed", err));
    }
    return NextResponse.json({ ok: Boolean(log) });
  }
  return bad("action");
}

function publicIdentity(who: BotIdentity | null) {
  return who ? { role: who.role, email: who.email, storeName: who.storeName, isVerified: who.isVerified } : null;
}
