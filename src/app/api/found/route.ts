import { NextRequest, NextResponse } from "next/server";
import { createFoundReport } from "@/lib/found";
import { parseFoundInput } from "@/lib/found-input";
import { rateLimit } from "@/lib/rate-limit";
import { announceFoundPhone } from "@/lib/telegram/events";

/**
 * Public: someone found a phone. Saved for the admin; if a published STOLEN/LOST record matches the IMEI,
 * its owner is told the finder's contact. The owner's own contact is never returned.
 */
export async function POST(request: NextRequest) {
  const limited = rateLimit(request, "found-report", 5, 60 * 60 * 1000);
  if (limited) return limited;

  const parsed = parseFoundInput(await request.json().catch(() => null));
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });

  const { report, matched, device } = await createFoundReport(parsed.data);
  await announceFoundPhone({ ...report, device, matched });
  return NextResponse.json({ ok: true, matched }, { status: 201 });
}
