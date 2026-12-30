import { NextRequest, NextResponse } from "next/server";
import { requireStore, type StoreAccess } from "@/lib/access";
import { can } from "@/lib/access-rules";
import { EXPENSE_CATEGORIES } from "@/lib/expense-categories";
import { normalizeImei } from "@/lib/imei";
import { checkImeis, sendBuyerCode, storeWallet, type Buyer } from "@/lib/imego";
import { allow } from "@/lib/rate-limit";
import {
  addBranch, addPhones, addStock, closeShift, isOwnBranch, moveCash, moveStock, openShift, PAY_METHODS, registeredSaleImei, removeStock,
  returnSale, sellForCash, setStockPrice, ShopError, shopState, stockedImeis, stockImei, type PayMethod,
} from "@/lib/shop";
import { getStoreById } from "@/lib/store";

const MAX_SUM = 1_000_000_000;
const MAX_QTY = 10_000;
const MAX_TEXT = 200;
/** One "add-phones" call; the page sends bigger deliveries in parts. */
const MAX_PHONES = 100;
const MAX_CHECK = 10;
const HOUR_MS = 60 * 60 * 1000;
/** Per store and hour. */
const LIMITS = { sms: 20, code: 40, check: 1000 };

const text = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, MAX_TEXT) : "");

function whole(v: unknown, what: string, min: number, max = MAX_SUM): number {
  if (typeof v !== "number" || !Number.isInteger(v) || v < min || v > max) throw new ShopError(`${what} noto'g'ri`);
  return v;
}

function need(v: unknown, what: string): string {
  const value = text(v);
  if (!value) throw new ShopError(`${what} kiriting`);
  return value;
}

function limit(storeId: string, what: keyof typeof LIMITS): void {
  if (!allow(`shop-${what}:${storeId}`, LIMITS[what], HOUR_MS)) throw new ShopError("Juda ko'p urinish. Bir soatdan keyin davom eting.");
}

/** Both SIM slots of one phone, checked. */
function imeisOf(body: Record<string, unknown>): { imei: string | null; imei2: string | null } {
  const imei = text(body.imei) ? normalizeImei(text(body.imei)) : null;
  const imei2 = text(body.imei2) ? normalizeImei(text(body.imei2)) : null;
  if ((text(body.imei) && !imei) || (text(body.imei2) && (!imei2 || imei2 === imei))) throw new ShopError("IMEI noto'g'ri (15 raqam)");
  return { imei, imei2: imei ? imei2 : null };
}

function phonesOf(body: Record<string, unknown>) {
  const rows = Array.isArray(body.phones) ? (body.phones as Record<string, unknown>[]) : [];
  if (rows.length === 0 || rows.length > MAX_PHONES) throw new ShopError(`Bir martada 1–${MAX_PHONES} ta telefon kiriting`);
  const shared = { cost: whole(body.cost, "Tannarx", 0), price: whole(body.price, "Narx", 1), qty: 1, supplier: text(body.supplier) || null };
  return rows.map((row) => {
    const imeis = imeisOf(row ?? {});
    if (!imeis.imei) throw new ShopError("IMEI noto'g'ri (15 raqam)");
    return { ...shared, ...imeis, model: need(row.model, "Telefon nomini") };
  });
}

/** What the scanner's list shows for an IMEI. Without IMEGO the phone can still be taken in, only unchecked. */
async function lookUp(storeId: string, raw: unknown) {
  limit(storeId, "check");
  const imeis = (Array.isArray(raw) ? raw.slice(0, MAX_CHECK) : []).map((v) => normalizeImei(text(v))).filter((v) => v !== null);
  if (imeis.length === 0) throw new ShopError("IMEI noto'g'ri (15 raqam)");
  const [known, stocked] = await Promise.all([checkImeis(imeis), stockedImeis(storeId, imeis)]);
  return { isChecked: known !== null, isInStock: stocked.length > 0, model: known?.find((k) => k.model)?.model ?? "", flag: known?.find((k) => k.flag)?.flag ?? null };
}

function buyerOf(body: Record<string, unknown>): Buyer | undefined {
  if (!text(body.buyerPhone)) return undefined;
  return { phone: text(body.buyerPhone), name: need(body.buyerName, "Xaridor ismini"), code: need(body.code, "SMS kodni") };
}

/** Staff work in their own branch; the owner picks one ("" or missing = the main shop). */
async function placeOf(access: StoreAccess, wanted: unknown) {
  const branchId = access.role === "STORE_ADMIN" ? text(wanted) || null : access.branchId;
  if (!(await isOwnBranch(access.storeId, branchId))) throw new ShopError("Filial topilmadi");
  return { storeId: access.storeId, branchId };
}

function failure(err: unknown): NextResponse {
  if (err instanceof ShopError) return NextResponse.json({ error: err.message }, { status: 409 });
  console.error("[shop]", err);
  return NextResponse.json({ error: "Server xatosi" }, { status: 500 });
}

export async function GET(req: NextRequest) {
  const access = await requireStore(req, "SELL");
  if (access instanceof NextResponse) return access;
  try {
    const place = await placeOf(access, req.nextUrl.searchParams.get("branchId"));
    const isOwner = can(access.role, "OWNER");
    const [state, store, wallet] = await Promise.all([shopState(place, isOwner), getStoreById(access.storeId), storeWallet(access.storeId)]);
    return NextResponse.json({ ...state, fee: wallet?.price ?? 0, balance: isOwner ? (wallet?.balance ?? null) : null, hasImego: wallet !== null, branchId: place.branchId, isOwner, role: access.role, email: access.email, storeName: store?.name ?? "" });
  } catch (err) {
    return failure(err);
  }
}

const OWNER_ACTIONS = ["add-stock", "add-phones", "check-imeis", "set-price", "move-stock", "remove-stock", "add-branch", "return", "return-code"];

/** POST { action, branchId?, … } — see `run`. Answers { ok: true, …result }. */
export async function POST(req: NextRequest) {
  const access = await requireStore(req, "SELL");
  if (access instanceof NextResponse) return access;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const action = text(body?.action);
  if (!body || !action) return NextResponse.json({ error: "action" }, { status: 400 });
  if (OWNER_ACTIONS.includes(action) && !can(access.role, "OWNER")) {
    return NextResponse.json({ error: "Bu amal faqat do'kon egasiga ruxsat etilgan" }, { status: 403 });
  }
  try {
    return NextResponse.json({ ok: true, ...(await run(action, access, body)) });
  } catch (err) {
    return failure(err);
  }
}

async function run(action: string, access: StoreAccess, body: Record<string, unknown>): Promise<object | void> {
  const { storeId, author } = access;
  const place = await placeOf(access, body.branchId);
  switch (action) {
    case "open-shift":
      return openShift(place, whole(body.cash, "Kassadagi naqd pul", 0), author);
    case "close-shift":
      return closeShift(place, whole(body.cash, "Sanalgan naqd pul", 0), author);
    case "cash": {
      const amount = whole(body.amount, "Summa", -MAX_SUM);
      if (amount === 0) throw new ShopError("Summa kiriting");
      // "" = not an expense: handed to the owner or the bank, paid to a supplier.
      const category = text(body.category);
      if (category && !Object.hasOwn(EXPENSE_CATEGORIES, category)) throw new ShopError("Chiqim turini tanlang");
      return moveCash(place, amount, need(body.note, "Izoh"), author, category || null);
    }
    case "sell": {
      const method = body.method as PayMethod;
      if (!PAY_METHODS.includes(method)) throw new ShopError("To'lov turini tanlang");
      const qty = whole(body.qty, "Soni", 1, MAX_QTY);
      const price = whole(body.price, "Narx", 1);
      if (qty * price > MAX_SUM) throw new ShopError("Summa juda katta");
      const buyer = buyerOf(body);
      if (buyer) limit(storeId, "code");
      return sellForCash(place, { itemId: text(body.itemId), qty, price, method, seller: author, sellerId: access.userId, canDiscount: can(access.role, "OWNER"), buyer });
    }
    case "buyer-code": {
      const imei = await stockImei(place, text(body.itemId));
      const [phone, name] = [need(body.buyerPhone, "Xaridor raqamini"), need(body.buyerName, "Xaridor ismini")];
      limit(storeId, "sms");
      return { masked: await sendBuyerCode(storeId, { action: "handover-send", imei, phone, name }) };
    }
    case "return":
      if (text(body.code)) limit(storeId, "code");
      return returnSale(storeId, text(body.saleId), author, text(body.code));
    case "return-code": {
      const imei = await registeredSaleImei(storeId, text(body.saleId));
      limit(storeId, "sms");
      return { masked: await sendBuyerCode(storeId, { action: "release-send", imei }) };
    }
    case "check-imeis":
      return lookUp(storeId, body.imeis);
    case "add-phones":
      return addPhones(place, phonesOf(body));
    case "add-stock": {
      const { imei, imei2 } = imeisOf(body);
      return addStock(place, {
        model: need(body.model, "Tovar nomini"),
        imei,
        imei2,
        cost: whole(body.cost, "Tannarx", 0),
        price: whole(body.price, "Narx", 1),
        qty: imei ? 1 : whole(body.qty, "Soni", 1, MAX_QTY),
        supplier: text(body.supplier) || null,
      });
    }
    case "set-price":
      return setStockPrice(storeId, text(body.itemId), whole(body.price, "Narx", 1));
    case "move-stock":
      return moveStock(storeId, text(body.itemId), text(body.toBranchId) || null);
    case "remove-stock":
      return removeStock(storeId, text(body.itemId));
    case "add-branch":
      return addBranch(storeId, need(body.name, "Filial nomini"));
    default:
      throw new ShopError("Noma'lum amal");
  }
}
