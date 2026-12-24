import { NextResponse, type NextRequest } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import {
  AppleJwsError,
  creditAppleTopup,
  verifyAppleJws,
  type AppleTransaction,
} from "@/lib/wallet-apple";

const MAX_JWS_LENGTH = 20_000;

/**
 * The iOS app hands over a StoreKit 2 purchase: body { jws } (Transaction.jwsRepresentation). Credits the signed-in
 * account once; the app finishes the transaction only after an ok here, so a failed call is retried on next launch.
 */
export async function POST(request: NextRequest) {
  const session = await getCurrentSession();
  if (!session || session.role === "ADMIN")
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const limited = rateLimit(request, "wallet-apple", 60, 60 * 60 * 1000);
  if (limited) return limited;

  const body = (await request.json().catch(() => null)) as {
    jws?: unknown;
  } | null;
  const jws =
    typeof body?.jws === "string" && body.jws.length <= MAX_JWS_LENGTH
      ? body.jws
      : null;
  if (!jws)
    return NextResponse.json({ error: "BAD_TRANSACTION" }, { status: 400 });

  let tx: AppleTransaction;
  try {
    tx = verifyAppleJws<AppleTransaction>(jws);
  } catch (error) {
    if (!(error instanceof AppleJwsError)) throw error;
    console.warn("[wallet-apple] rejected JWS:", error.message);
    return NextResponse.json({ error: "BAD_TRANSACTION" }, { status: 400 });
  }
  const result = await creditAppleTopup(session.userId, tx);
  if (!result.ok)
    return NextResponse.json(
      { error: result.error },
      { status: result.error === "WRONG_ACCOUNT" ? 403 : 400 },
    );
  return NextResponse.json(result);
}
