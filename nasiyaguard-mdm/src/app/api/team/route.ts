import { NextRequest, NextResponse } from "next/server";
import { can, type Permission } from "@/lib/access-rules";
import { requireStore, type StoreAccess } from "@/lib/access";
import { tashkentDay } from "@/lib/payment-due";
import { ShopError } from "@/lib/shop";
import { addSalaryEntry, currentDay, endDay, paySheet, removeSalaryEntry, setPayTerms, setShopPoint, setWorkRules, startDay, workSettings, type Point } from "@/lib/team";

const MAX_SUM = 1_000_000_000;
const ENTRY_KINDS = ["BONUS", "FINE", "PAYOUT"];

const text = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");

function whole(v: unknown, what: string, min = 0, max = MAX_SUM): number {
  if (typeof v !== "number" || !Number.isInteger(v) || v < min || v > max) throw new ShopError(`${what} noto'g'ri`);
  return v;
}

function point(v: unknown): Point | null {
  if (v === null || v === undefined) return null;
  const { latitude, longitude, accuracy } = v as Record<string, unknown>;
  const ok = [latitude, longitude, accuracy].every((n) => typeof n === "number" && Number.isFinite(n));
  if (!ok || Math.abs(latitude as number) > 90 || Math.abs(longitude as number) > 180 || (accuracy as number) < 0) throw new ShopError("Joylashuv noto'g'ri");
  return { latitude, longitude, accuracy } as Point;
}

function failure(err: unknown): NextResponse {
  if (err instanceof ShopError) return NextResponse.json({ error: err.message }, { status: 409 });
  console.error("[team]", err);
  return NextResponse.json({ error: "Server xatosi" }, { status: 500 });
}

/** ?month=YYYY-MM. The owner gets everybody and the settings; staff get their own row. */
export async function GET(req: NextRequest) {
  const access = await requireStore(req, "VIEW");
  if (access instanceof NextResponse) return access;
  const month = req.nextUrl.searchParams.get("month") || tashkentDay(Date.now()).slice(0, 7);
  const isOwner = can(access.role, "OWNER");
  try {
    const [rows, settings, today] = await Promise.all([
      paySheet(access.storeId, month, isOwner ? undefined : access.userId),
      workSettings(access.storeId),
      isOwner ? null : currentDay(access.userId),
    ]);
    return NextResponse.json({ rows, settings, today, month, isOwner, role: access.role, email: access.email });
  } catch (err) {
    return failure(err);
  }
}

export async function POST(req: NextRequest) {
  const body = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  const isClock = body.action === "start" || body.action === "end";
  const permission: Permission = isClock ? "VIEW" : "OWNER";
  const access = await requireStore(req, permission);
  if (access instanceof NextResponse) return access;
  try {
    await run(access, body);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return failure(err);
  }
}

async function run(access: StoreAccess, body: Record<string, unknown>): Promise<void> {
  const { storeId, userId, branchId } = access;
  switch (body.action) {
    case "start":
    case "end":
      if (access.role === "STORE_ADMIN") throw new ShopError("Davomat faqat xodimlar uchun");
      return (body.action === "start" ? startDay : endDay)({ storeId, userId, branchId }, point(body.at));
    case "rules": {
      const workStart = text(body.workStart) || null;
      if (workStart && !/^([01]\d|2[0-3]):[0-5]\d$/.test(workStart)) throw new ShopError("Ish boshlanish vaqti noto'g'ri");
      return setWorkRules(storeId, { workStart, lateFine: whole(body.lateFine, "Jarima") });
    }
    case "place": {
      const at = body.isCleared === true ? null : point(body.at);
      if (!at && body.isCleared !== true) throw new ShopError("Joylashuvni aniqlab bo'lmadi. Brauzerga ruxsat bering va GPS'ni yoqing");
      return setShopPoint(storeId, text(body.branchId) || null, at);
    }
    case "terms":
      return setPayTerms(storeId, text(body.userId), {
        monthPay: whole(body.monthPay, "Oylik"), dayPay: whole(body.dayPay, "Kunlik"), bonusBps: whole(body.bonusBps, "Foiz", 0, 10_000),
      });
    case "entry": {
      const kind = text(body.kind);
      const month = text(body.month);
      if (!ENTRY_KINDS.includes(kind) || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new ShopError("Yozuv noto'g'ri");
      return addSalaryEntry(
        { storeId, userId: text(body.userId), month, kind, amount: whole(body.amount, "Summa", 1), note: text(body.note), author: access.author },
        kind === "PAYOUT" && body.source === "TILL" ? { branchId: null } : null
      );
    }
    case "remove-entry":
      return removeSalaryEntry(storeId, text(body.id));
    default:
      throw new ShopError("Noma'lum amal");
  }
}
