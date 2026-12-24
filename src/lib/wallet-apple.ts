import { createHash, verify, X509Certificate } from "node:crypto";
import { APPLE_TOPUPS } from "./apple-topups";
import { prisma } from "./prisma";
import { withDb } from "./store";
import { announceWalletPayment } from "./telegram/events";
import { ledgerMoveDemo, ledgerMoveTx } from "./wallet";

/**
 * Wallet top-up through Apple In-App Purchase (StoreKit 2). The app buys a consumable and sends us its signed
 * transaction (JWS); we check Apple's certificate chain ourselves, so no App Store Server API key is needed.
 * Refunds arrive as App Store Server Notifications V2 at /api/wallet/apple/notify.
 */

export const APPLE_BUNDLE_ID = "uz.temdon.imei";
/** SHA-256 of "Apple Root CA - G3" (apple.com/certificateauthority/AppleRootCA-G3.cer), valid until 2039. */
const APPLE_ROOT_G3_SHA256 =
  "63343ABFB89A6A03EBB57E9B3F5FA7BE7C4F5C756F3017B3A8C488C3653E9179";
// DER of the marker OIDs Apple puts in the chain: 1.2.840.113635.100.6.11.1 (leaf), 1.2.840.113635.100.6.2.1 (WWDR G6).
const LEAF_OID = Buffer.from("060a2a864886f76364060b01", "hex");
const INTERMEDIATE_OID = Buffer.from("060a2a864886f76364060201", "hex");

export interface StoredWalletAppleTx {
  id: string; // Apple transactionId
  userId: string;
  productId: string;
  amount: number; // so'm credited
  environment: string; // "Production" | "Sandbox"
  refunded: boolean;
  createdAt: string;
}

/** The fields of a StoreKit 2 transaction we use. */
export interface AppleTransaction {
  transactionId: string;
  bundleId: string;
  productId: string;
  type: string;
  quantity?: number;
  appAccountToken?: string;
  environment: string;
  revocationDate?: number;
}

export class AppleJwsError extends Error {}

const b64url = (part: string) => Buffer.from(part, "base64url");

/**
 * Checks a JWS Apple signed (a transaction or a notification) and returns its payload. `rootSha256` and `now` exist
 * for tests; production always pins Apple Root CA G3.
 */
export function verifyAppleJws<T>(
  jws: string,
  rootSha256 = APPLE_ROOT_G3_SHA256,
  now = new Date(),
): T {
  const parts = typeof jws === "string" ? jws.split(".") : [];
  if (parts.length !== 3) throw new AppleJwsError("not a JWS");
  let header: { alg?: string; x5c?: string[] };
  try {
    header = JSON.parse(b64url(parts[0]).toString("utf8"));
  } catch {
    throw new AppleJwsError("bad header");
  }
  if (
    header.alg !== "ES256" ||
    !Array.isArray(header.x5c) ||
    header.x5c.length !== 3
  )
    throw new AppleJwsError("bad header");
  let chain: X509Certificate[];
  try {
    chain = header.x5c.map(
      (c) => new X509Certificate(Buffer.from(c, "base64")),
    );
  } catch {
    throw new AppleJwsError("bad certificate");
  }
  const [leaf, intermediate, root] = chain;
  if (root.fingerprint256.replace(/:/g, "").toUpperCase() !== rootSha256)
    throw new AppleJwsError("untrusted root");
  if (
    !leaf.verify(intermediate.publicKey) ||
    !intermediate.verify(root.publicKey) ||
    !root.verify(root.publicKey)
  ) {
    throw new AppleJwsError("broken chain");
  }
  if (
    chain.some((c) => now < new Date(c.validFrom) || now > new Date(c.validTo))
  )
    throw new AppleJwsError("expired certificate");
  if (
    !leaf.raw.includes(LEAF_OID) ||
    !intermediate.raw.includes(INTERMEDIATE_OID)
  )
    throw new AppleJwsError("not an App Store certificate");
  const signed = Buffer.from(`${parts[0]}.${parts[1]}`);
  if (
    !verify(
      "sha256",
      signed,
      { key: leaf.publicKey, dsaEncoding: "ieee-p1363" },
      b64url(parts[2]),
    )
  )
    throw new AppleJwsError("bad signature");
  try {
    return JSON.parse(b64url(parts[1]).toString("utf8")) as T;
  } catch {
    throw new AppleJwsError("bad payload");
  }
}

/** The UUID the app passes to StoreKit as appAccountToken, so a transaction can only credit the account that bought it. */
export function appleAccountToken(userId: string): string {
  const h = createHash("sha256")
    .update(`imego-apple-account:${userId}`)
    .digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${((parseInt(h[16], 16) & 0x3) | 0x8).toString(16)}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

export type AppleCreditResult =
  | { ok: true; amount: number; balance: number | null; duplicate: boolean }
  | { ok: false; error: "BAD_TRANSACTION" | "WRONG_ACCOUNT" };

/** Credits a verified transaction once (Apple's transactionId is the key); a retry of the same one is a duplicate. */
export async function creditAppleTopup(
  userId: string,
  tx: AppleTransaction,
): Promise<AppleCreditResult> {
  const unit = APPLE_TOPUPS[tx.productId];
  const quantity = tx.quantity ?? 1;
  const fresh =
    tx.bundleId === APPLE_BUNDLE_ID &&
    tx.type === "Consumable" &&
    !tx.revocationDate;
  if (
    !unit ||
    !fresh ||
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    quantity > 10 ||
    !/^\d{1,30}$/.test(tx.transactionId)
  ) {
    return { ok: false, error: "BAD_TRANSACTION" };
  }
  if (tx.appAccountToken?.toLowerCase() !== appleAccountToken(userId))
    return { ok: false, error: "WRONG_ACCOUNT" };

  const amount = unit * quantity;
  const row: StoredWalletAppleTx = {
    id: tx.transactionId,
    userId,
    productId: tx.productId,
    amount,
    environment: tx.environment === "Production" ? "Production" : "Sandbox",
    refunded: false,
    createdAt: new Date().toISOString(),
  };
  const note =
    row.environment === "Production"
      ? "App Store orqali to'ldirildi"
      : "App Store (sinov)";
  const line = {
    userId,
    amount,
    kind: "TOPUP" as const,
    note,
    createdBy: "apple",
  };
  const { data } = await withDb<number | null>(
    async () => {
      try {
        return await prisma.$transaction(async (db) => {
          await db.walletAppleTx.create({
            data: { ...row, createdAt: new Date(row.createdAt) },
          });
          return ledgerMoveTx(db, line);
        });
      } catch (err) {
        if ((err as { code?: string }).code === "P2002") return null; // already credited
        throw err;
      }
    },
    (db) => {
      const list = db.walletAppleTxs ?? [];
      if (list.some((t) => t.id === row.id)) return { result: null };
      const balance = ledgerMoveDemo(db, line, `wtx_apple_${row.id}`);
      db.walletAppleTxs = [...list, row];
      return { result: balance, dirty: true };
    },
  );
  if (data === null) {
    const owner = await appleTxOwner(row.id);
    return owner === userId
      ? { ok: true, amount, balance: null, duplicate: true }
      : { ok: false, error: "WRONG_ACCOUNT" };
  }
  void announceWalletPayment(
    userId,
    amount,
    "App Store",
    `Apple ${row.id}${row.environment === "Sandbox" ? " (sandbox)" : ""}`,
  );
  return { ok: true, amount, balance: data, duplicate: false };
}

async function appleTxOwner(id: string): Promise<string | null> {
  const { data } = await withDb<string | null>(
    async () =>
      (
        await prisma.walletAppleTx.findUnique({
          where: { id },
          select: { userId: true },
        })
      )?.userId ?? null,
    (db) => ({
      result:
        (db.walletAppleTxs ?? []).find((t) => t.id === id)?.userId ?? null,
    }),
  );
  return data;
}

/**
 * Apple refunded a top-up: takes the credit back once, as far as the balance allows (spent money cannot be taken
 * back, the admin sees the shortfall in the note). Returns the so'm taken, or null when the transaction is unknown.
 */
export async function refundAppleTopup(
  transactionId: string,
): Promise<number | null> {
  const { data } = await withDb<number | null>(
    async () =>
      prisma.$transaction(async (db) => {
        const tx = await db.walletAppleTx.findUnique({
          where: { id: transactionId },
        });
        if (!tx) return null;
        const marked = await db.walletAppleTx.updateMany({
          where: { id: transactionId, refunded: false },
          data: { refunded: true },
        });
        if (marked.count !== 1) return 0;
        const user = await db.user.findUnique({
          where: { id: tx.userId },
          select: { walletBalance: true },
        });
        const take = Math.min(tx.amount, user?.walletBalance ?? 0);
        if (take > 0)
          await ledgerMoveTx(db, refundLine(tx.userId, take, tx.amount));
        return take;
      }),
    (db) => {
      const list = db.walletAppleTxs ?? [];
      const tx = list.find((t) => t.id === transactionId);
      if (!tx) return { result: null };
      if (tx.refunded) return { result: 0 };
      const balance =
        db.users.find((u) => u.id === tx.userId)?.walletBalance ?? 0;
      const take = Math.min(tx.amount, balance);
      if (take > 0) ledgerMoveDemo(db, refundLine(tx.userId, take, tx.amount));
      db.walletAppleTxs = list.map((t) =>
        t.id === transactionId ? { ...t, refunded: true } : t,
      );
      return { result: take, dirty: true };
    },
  );
  return data;
}

function refundLine(userId: string, take: number, amount: number) {
  const short = amount - take;
  return {
    userId,
    amount: -take,
    kind: "CHARGE" as const,
    note:
      short > 0
        ? `Apple pulni qaytardi (${short} so'm yetmadi)`
        : "Apple pulni qaytardi",
    createdBy: "apple",
  };
}
