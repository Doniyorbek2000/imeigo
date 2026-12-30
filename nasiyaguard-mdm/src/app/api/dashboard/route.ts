import { NextRequest, NextResponse } from "next/server";
import { requireStore } from "@/lib/access";
import { getStoreById, getStoreDevices, enrollDevice } from "@/lib/store";
import { normalizeImei } from "@/lib/imei";
import { normalizeUzPhone } from "@/lib/new-store";
import { effectivePaymentStatus } from "@/lib/payment-due";
import { payInstallmentFee } from "@/lib/imego";
import { bookInstallmentSale, ShopError } from "@/lib/shop";
import { buildPlan, MAX_MONTHS } from "@/lib/plan";

export async function GET(req: NextRequest) {
  const session = await requireStore(req, "VIEW");
  if (session instanceof NextResponse) return session;
  try {
    const [data, store] = await Promise.all([getStoreDevices(session.storeId), getStoreById(session.storeId)]);
    return NextResponse.json({ ...data, store, role: session.role });
  } catch (err) {
    console.error("[dashboard GET]", err);
    return NextResponse.json({ error: "Server xatosi" }, { status: 500 });
  }
}

/** Far above any phone price, and inside the DB's 32-bit Int. */
const MAX_DEBT = 1_000_000_000;

function str(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

export async function POST(req: NextRequest) {
  const session = await requireStore(req, "SELL");
  if (session instanceof NextResponse) return session;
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
      model: str(body.model),
      customerName: str(body.customerName),
      // One format, so the buyer finds this debt in the IMEI app by the number they sign in with.
      customerPhone: normalizeUzPhone(str(body.customerPhone)) ?? "",
    };
    const missing = Object.entries(fields).find(([, v]) => !v);
    if (missing) {
      const what = missing[0] === "customerPhone" ? "Mijoz telefoni noto'g'ri (+998 XX XXX XX XX)" : `${missing[0]} maydoni talab qilinadi`;
      return NextResponse.json({ error: what }, { status: 400 });
    }

    const totalDebt = Number(body.totalDebt);
    if (!Number.isInteger(totalDebt) || totalDebt <= 0 || totalDebt > MAX_DEBT) {
      return NextResponse.json({ error: "Qarz summasi 1 dan 1 000 000 000 so'mgacha butun son bo'lishi kerak" }, { status: 400 });
    }

    const downPayment = Number(body.downPayment ?? 0);
    if (!Number.isInteger(downPayment) || downPayment < 0 || downPayment > MAX_DEBT) {
      return NextResponse.json({ error: "Boshlang'ich to'lovni tekshiring" }, { status: 400 });
    }

    const plan = buildPlan(totalDebt, Number(body.months), str(body.firstDue));
    if (!plan) {
      return NextResponse.json({ error: `Muddat (1–${MAX_MONTHS} oy) va birinchi to'lov sanasini tekshiring` }, { status: 400 });
    }
    // A first payment already in the past would count as overdue (and could lock the phone) on day one.
    if (effectivePaymentStatus({ status: "PENDING", dueDate: plan[0].dueDate }) === "OVERDUE") {
      return NextResponse.json({ error: "Birinchi to'lov sanasi o'tib ketgan" }, { status: 400 });
    }

    // Paid before the phone is registered: a phone in the public registry cannot be taken back quietly.
    const refund = await payInstallmentFee(session.storeId, imei2 ? [imei, imei2] : [imei]);
    const device = await enrollDevice({
      imei,
      imei2,
      serialNumber: str(body.serialNumber),
      plan,
      ...fields,
      platform: body.platform === "IOS" ? "IOS" : "ANDROID",
      totalDebt,
      downPayment,
      storeId: session.storeId,
    }).catch(async (err) => {
      await refund();
      throw err;
    });
    if (!device || device === "NO_CREDITS") await refund();
    if (device === "NO_CREDITS") {
      return NextResponse.json(
        { error: "Litsenziya krediti tugagan. Kredit olish uchun administrator bilan bog'laning." },
        { status: 403 }
      );
    }
    if (!device) {
      return NextResponse.json({ error: "Bu IMEI allaqachon ro'yxatga olingan" }, { status: 409 });
    }

    // The phone is sold either way; a stock or till entry that failed is reported, not rolled back.
    const isBooked = await bookInstallmentSale(
      { storeId: session.storeId, branchId: session.branchId },
      { deviceId: device.id, imei, imei2, model: device.model, debt: totalDebt, downPayment, seller: session.author, sellerId: session.userId }
    ).then(() => true, (err) => (console.error("[dashboard POST] shop booking", err), false));
    return NextResponse.json({ ok: true, device, isBooked }, { status: 201 });
  } catch (err) {
    if (err instanceof ShopError) return NextResponse.json({ error: err.message }, { status: 409 });
    console.error("[dashboard POST]", err);
    return NextResponse.json({ error: "Server xatosi" }, { status: 500 });
  }
}
