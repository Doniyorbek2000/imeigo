import { NextRequest, NextResponse } from "next/server";
import { getMdmSession } from "@/lib/auth";
import { getStoreById, getStoreDevices, enrollDevice } from "@/lib/store";
import { normalizeImei } from "@/lib/imei";

export async function GET(req: NextRequest) {
  const session = await getMdmSession(req);
  if (!session || !session.storeId) {
    return NextResponse.json({ error: "Avtorizatsiya talab qilinadi" }, { status: 401 });
  }
  try {
    const [data, store] = await Promise.all([getStoreDevices(session.storeId), getStoreById(session.storeId)]);
    return NextResponse.json({ ...data, store });
  } catch (err) {
    console.error("[dashboard GET]", err);
    return NextResponse.json({ error: "Server xatosi" }, { status: 500 });
  }
}

function str(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

export async function POST(req: NextRequest) {
  const session = await getMdmSession(req);
  if (!session || !session.storeId) {
    return NextResponse.json({ error: "Avtorizatsiya talab qilinadi" }, { status: 401 });
  }
  try {
    // Only verified stores may put phones into the public registry as "on installment".
    const store = await getStoreById(session.storeId);
    if (!store?.isVerified) {
      return NextResponse.json(
        { error: "Do'koningiz hali tasdiqlanmagan. Tasdiqlangach telefon qo'sha olasiz." },
        { status: 403 }
      );
    }

    const body = (await req.json()) as Record<string, unknown>;

    const imei = normalizeImei(str(body.imei));
    if (!imei) {
      return NextResponse.json(
        { error: "IMEI noto'g'ri (15 raqam, Luhn tekshiruvi)" },
        { status: 400 }
      );
    }

    // Optional second SIM slot: empty is fine, otherwise it must be a different valid IMEI.
    const imei2Raw = str(body.imei2);
    const imei2 = imei2Raw ? normalizeImei(imei2Raw) : null;
    if (imei2Raw && (!imei2 || imei2 === imei)) {
      return NextResponse.json(
        { error: "IMEI 2 noto'g'ri (15 raqam, Luhn, IMEI 1 dan farqli)" },
        { status: 400 }
      );
    }

    const fields = {
      serialNumber: str(body.serialNumber),
      model: str(body.model),
      customerName: str(body.customerName),
      customerPhone: str(body.customerPhone),
    };
    const missing = Object.entries(fields).find(([, v]) => !v);
    if (missing) {
      return NextResponse.json({ error: `${missing[0]} maydoni talab qilinadi` }, { status: 400 });
    }

    const totalDebt = Number(body.totalDebt);
    if (!Number.isInteger(totalDebt) || totalDebt <= 0) {
      return NextResponse.json({ error: "totalDebt musbat butun son bo'lishi kerak" }, { status: 400 });
    }

    const device = await enrollDevice({
      imei,
      imei2,
      ...fields,
      platform: body.platform === "IOS" ? "IOS" : "ANDROID",
      totalDebt,
      storeId: session.storeId,
    });
    if (device === "NO_CREDITS") {
      return NextResponse.json(
        { error: "Litsenziya krediti tugagan. Kredit olish uchun administrator bilan bog'laning." },
        { status: 403 }
      );
    }
    if (!device) {
      return NextResponse.json({ error: "Bu IMEI allaqachon ro'yxatga olingan" }, { status: 409 });
    }

    return NextResponse.json({ ok: true, device }, { status: 201 });
  } catch (err) {
    console.error("[dashboard POST]", err);
    return NextResponse.json({ error: "Server xatosi" }, { status: 500 });
  }
}
