import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { getPartnerDashboardData } from "@/lib/store";
import { addPartnerRecord } from "@/lib/partner-records";
import { SeedImeiStatus } from "@/lib/seed-data";
import { getStoreAlerts } from "@/lib/partner-alerts";

const MAX_BULK_ENTRIES = 500;

const text = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");

const ALLOWED_PARTNER_STATUSES = new Set<SeedImeiStatus>([
  "INSTALLMENT",
  "STOLEN",
  "LOST",
  "MDM_LOCKED",
  "CLEAN",
]);

export async function GET() {
  const session = await getCurrentSession();
  if (!session || !session.partnerStoreId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [{ data }, { data: alerts }] = await Promise.all([
    getPartnerDashboardData(session.partnerStoreId),
    getStoreAlerts(session.partnerStoreId),
  ]);
  return NextResponse.json({
    ...data,
    alerts,
    telegramLinked: Boolean(data.store?.telegramChatId),
    telegramAvailable: Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim()),
  });
}

export async function POST(request: NextRequest) {
  const session = await getCurrentSession();
  if (!session || !session.partnerStoreId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { data: dashboard } = await getPartnerDashboardData(
      session.partnerStoreId
    );
    if (!dashboard.store) {
      return NextResponse.json(
        { error: "Partner store not found" },
        { status: 404 }
      );
    }

    const status: SeedImeiStatus = ALLOWED_PARTNER_STATUSES.has(body?.status)
      ? body.status
      : "INSTALLMENT";

    // Single IMEI or bulk entries array. Every entry is coerced the same way: a non-string field in a bulk row
    // used to throw mid-batch, after earlier rows were already charged and created.
    const rawEntries = (Array.isArray(body?.entries) ? body.entries.slice(0, MAX_BULK_ENTRIES) : [body]).map(
      (e: Record<string, unknown> | null) => ({
        imei: text(e?.imei, 32),
        imei2: text(e?.imei2, 32),
        serialNumber: text(e?.serialNumber, 64),
        contractNumber: text(e?.contractNumber, 100),
        description: text(e?.description, 500),
      })
    );

    const created = [];
    const errors = [];

    for (const entry of rawEntries) {
      // A failed row is refunded inside addPartnerRecord; the rows before it stay created and charged, so they are reported, not lost in a 400.
      const result = await addPartnerRecord(dashboard.store, session.userId, entry, status).catch((err) => {
        console.error("[partner/records] row failed", err instanceof Error ? err.message : err);
        return { error: "SERVER_ERROR" };
      });
      if ("error" in result) errors.push({ imei: entry?.imei, error: result.error });
      else created.push(result.record);
    }

    if (created.length === 0 && errors.length > 0) {
      const broke = errors.some((e) => e.error === "INSUFFICIENT_FUNDS");
      const duplicate = errors.every((e) => e.error === "DUPLICATE");
      return NextResponse.json(
        { error: broke ? "INSUFFICIENT_FUNDS" : duplicate ? "DUPLICATE" : "No valid IMEIs found", errors },
        { status: broke ? 402 : duplicate ? 409 : 400 }
      );
    }

    return NextResponse.json(
      {
        createdCount: created.length,
        errorCount: errors.length,
        created,
        errors,
        autoApproved: dashboard.store.verified,
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}
