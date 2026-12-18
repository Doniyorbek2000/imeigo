import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { parseCommunityReport } from "@/lib/community-report";
import { createImeiReport } from "@/lib/store";
import { decodeTac } from "@/lib/tac-db";
import { rateLimit } from "@/lib/rate-limit";
import { announceNewReport } from "@/lib/telegram/events";
import { contactLine } from "@/lib/lost-ticket";

/**
 * Public: an owner reports their phone stolen or lost. The record starts PENDING and stays
 * invisible to buyers until an admin approves it; the reporter's phone is admin-only.
 */
export async function POST(request: NextRequest) {
  const limited = rateLimit(request, "community-report", 3, 60 * 60 * 1000);
  if (limited) return limited;

  const parsed = parseCommunityReport(await request.json().catch(() => null));
  if ("error" in parsed) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const { imei, status, phone, extraPhone, description, caseNumber } = parsed.data;
  const tac = decodeTac(imei);
  const { data } = await createImeiReport({
    imei,
    tac: tac.tac,
    brand: tac.brand,
    model: tac.model,
    status,
    moderationStatus: "PENDING",
    sourceType: "COMMUNITY",
    storeName: null,
    contactInfo: contactLine(phone, extraPhone),
    description,
    proofUrl: null,
    contractNumber: caseNumber,
    // A signed-in reporter hears the moderation outcome and any "someone found it" message on Telegram.
    submittedById: (await getCurrentSession().catch(() => null))?.userId ?? null,
  });
  await announceNewReport(data);
  return NextResponse.json({ ok: true, id: data.id }, { status: 201 });
}
