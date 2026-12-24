import { NextResponse, type NextRequest } from "next/server";
import { rateLimit } from "@/lib/rate-limit";
import {
  APPLE_BUNDLE_ID,
  AppleJwsError,
  refundAppleTopup,
  verifyAppleJws,
  type AppleTransaction,
} from "@/lib/wallet-apple";

interface AppleNotification {
  notificationType: string;
  data?: { bundleId?: string; signedTransactionInfo?: string };
}

/**
 * App Store Server Notifications V2 (URL set in App Store Connect > App Information). Only REFUND matters for
 * consumables: the credit is taken back. Anything else verified gets 200 so Apple stops retrying.
 */
export async function POST(request: NextRequest) {
  const limited = rateLimit(request, "apple-notify", 600, 60 * 60 * 1000);
  if (limited) return limited;
  const body = (await request.json().catch(() => null)) as {
    signedPayload?: unknown;
  } | null;
  try {
    if (typeof body?.signedPayload !== "string")
      throw new AppleJwsError("no signedPayload");
    const note = verifyAppleJws<AppleNotification>(body.signedPayload);
    if (
      note.notificationType !== "REFUND" ||
      note.data?.bundleId !== APPLE_BUNDLE_ID ||
      !note.data.signedTransactionInfo
    ) {
      return NextResponse.json({ ok: true });
    }
    const tx = verifyAppleJws<AppleTransaction>(
      note.data.signedTransactionInfo,
    );
    const taken = await refundAppleTopup(tx.transactionId);
    return NextResponse.json({ ok: true, known: taken !== null });
  } catch (error) {
    if (!(error instanceof AppleJwsError)) throw error;
    console.warn("[apple-notify] rejected:", error.message);
    return NextResponse.json({ error: "BAD_SIGNATURE" }, { status: 400 });
  }
}
