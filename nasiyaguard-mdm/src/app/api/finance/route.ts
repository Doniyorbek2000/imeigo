import { NextRequest, NextResponse } from "next/server";
import { requireStore } from "@/lib/access";
import { EXPENSE_CATEGORIES } from "@/lib/expense-categories";
import { addExpense, monthRange, monthReport, removeExpense } from "@/lib/finance";
import { DAY_MS, parseDay, tashkentDay } from "@/lib/payment-due";
import { ShopError } from "@/lib/shop";
import { getStoreById } from "@/lib/store";

const MAX_SUM = 1_000_000_000;
const MAX_NOTE = 200;

/** ?month=YYYY-MM, this month by default. */
export async function GET(req: NextRequest) {
  const access = await requireStore(req, "OWNER");
  if (access instanceof NextResponse) return access;
  const month = req.nextUrl.searchParams.get("month") || tashkentDay(Date.now()).slice(0, 7);
  const range = monthRange(month);
  if (!range) return NextResponse.json({ error: "Oy noto'g'ri" }, { status: 400 });
  try {
    const [report, store] = await Promise.all([monthReport(access.storeId, range), getStoreById(access.storeId)]);
    return NextResponse.json({ ...report, month, email: access.email, storeName: store?.name ?? "" });
  } catch (err) {
    console.error("[finance GET]", err);
    return NextResponse.json({ error: "Server xatosi" }, { status: 500 });
  }
}

/** POST { action: "add", category, amount, note?, day } | { action: "remove", id } — expenses paid outside the till. */
export async function POST(req: NextRequest) {
  const access = await requireStore(req, "OWNER");
  if (access instanceof NextResponse) return access;
  const body = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  try {
    if (body.action === "remove") {
      await removeExpense(access.storeId, String(body.id ?? ""));
      return NextResponse.json({ ok: true });
    }
    if (body.action !== "add") return NextResponse.json({ error: "action" }, { status: 400 });
    const category = String(body.category ?? "");
    const amount = body.amount;
    const spentOn = parseDay(String(body.day ?? ""));
    if (!Object.hasOwn(EXPENSE_CATEGORIES, category)) throw new ShopError("Xarajat turini tanlang");
    if (typeof amount !== "number" || !Number.isInteger(amount) || amount < 1 || amount > MAX_SUM) throw new ShopError("Summa noto'g'ri");
    if (!spentOn || spentOn.getTime() > Date.now() + DAY_MS) throw new ShopError("Kun noto'g'ri");
    const note = typeof body.note === "string" ? body.note.trim().slice(0, MAX_NOTE) : "";
    await addExpense({ storeId: access.storeId, category, amount, note, author: access.author, spentOn });
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err) {
    if (err instanceof ShopError) return NextResponse.json({ error: err.message }, { status: 409 });
    console.error("[finance POST]", err);
    return NextResponse.json({ error: "Server xatosi" }, { status: 500 });
  }
}
