import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { parseNoImeiReport } from "@/lib/community-report";
import { createLostTicket } from "@/lib/lost-ticket";
import { rateLimit } from "@/lib/rate-limit";
import { announceLostTicket } from "@/lib/telegram/events";

/** Public: a stolen/lost report from someone who does not know the IMEI. Admin-only until an admin adds the IMEI. */
export async function POST(request: NextRequest) {
  // Shares the hourly budget with IMEI reports: same people, same abuse surface.
  const limited = rateLimit(request, "community-report", 3, 60 * 60 * 1000);
  if (limited) return limited;

  const parsed = parseNoImeiReport(await request.json().catch(() => null));
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });

  const submittedById = (await getCurrentSession().catch(() => null))?.userId ?? null;
  const ticket = await createLostTicket({ ...parsed.data, submittedById });
  await announceLostTicket(ticket);
  return NextResponse.json({ ok: true, id: ticket.id }, { status: 201 });
}
