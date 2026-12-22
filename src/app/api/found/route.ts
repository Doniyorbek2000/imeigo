import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { createFoundReport } from "@/lib/found";
import { parseFoundInput } from "@/lib/found-input";
import { rateLimit } from "@/lib/rate-limit";
import { foundSmsMessage, sendSms } from "@/lib/sms";
import { announceFoundPhone } from "@/lib/telegram/events";

/**
 * Public: someone found a phone. Saved for the admin; if a published STOLEN/LOST record matches the IMEI,
 * its owner is told. A signed-in finder's name and number go with it; a guest stays anonymous.
 */
export async function POST(request: NextRequest) {
  const limited = rateLimit(request, "found-report", 5, 60 * 60 * 1000);
  if (limited) return limited;

  const parsed = parseFoundInput(await request.json().catch(() => null));
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });

  const session = await getCurrentSession();
  // Owners sign in as "tel:998…": that is their number.
  const finderPhone = session?.email.startsWith("tel:") ? `+${session.email.slice(4)}` : "";
  const { report, matched, device, ownerBackup12 } = await createFoundReport({ ...parsed.data, finderName: session?.name || "Anonim", finderPhone });
  const ownerTexted = await textOwner(ownerBackup12, finderPhone);
  await announceFoundPhone({ ...report, device, matched, ownerTexted });
  return NextResponse.json({ ok: true, matched }, { status: 201 });
}

/** SMS to the owner's second SIM with the finder's number; false when it could not go (the admins step in). */
async function textOwner(backup12: string | null, finderPhone: string): Promise<boolean> {
  const text = backup12 && finderPhone ? foundSmsMessage(finderPhone) : null;
  if (!backup12 || !text) return false;
  try {
    await sendSms(backup12, text);
    return true;
  } catch (error) {
    console.error("[found] SMS to the owner failed", error instanceof Error ? error.message : error);
    return false;
  }
}
