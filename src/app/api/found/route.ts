import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { createFoundReport } from "@/lib/found";
import { parseFoundInput } from "@/lib/found-input";
import { rateLimit } from "@/lib/rate-limit";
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
  const { report, matched, device } = await createFoundReport({ ...parsed.data, finderName: session?.name || "Anonim", finderPhone });
  await announceFoundPhone({ ...report, device, matched });
  return NextResponse.json({ ok: true, matched }, { status: 201 });
}
