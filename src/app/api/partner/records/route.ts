import { NextRequest, NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth";
import { getPartnerDashboardData } from "@/lib/store";
import { addPartnerRecord } from "@/lib/partner-records";
import { SeedImeiStatus } from "@/lib/seed-data";
import { getStoreAlerts } from "@/lib/partner-alerts";

const MAX_BULK_ENTRIES = 500;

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

    // Support both single IMEI and bulk entries array
    const rawEntries: Array<{
      imei: string;
      imei2?: string;
      serialNumber?: string;
      contractNumber?: string;
      description?: string;
    }> = Array.isArray(body?.entries)
      ? body.entries.slice(0, MAX_BULK_ENTRIES)
      : [
          {
            imei: typeof body?.imei === "string" ? body.imei : "",
            imei2: typeof body?.imei2 === "string" ? body.imei2 : "",
            serialNumber: typeof body?.serialNumber === "string" ? body.serialNumber : "",
            contractNumber:
              typeof body?.contractNumber === "string"
                ? body.contractNumber
                : "",
            description:
              typeof body?.description === "string" ? body.description : "",
          },
        ];

    const created = [];
    const errors = [];

    for (const entry of rawEntries) {
      const result = await addPartnerRecord(dashboard.store, session.userId, entry, status);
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
