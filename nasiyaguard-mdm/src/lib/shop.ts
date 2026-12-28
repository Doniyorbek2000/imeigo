/**
 * Stock, sales and the till. PostgreSQL only: money and stock need real transactions, so there is no JSON demo twin.
 * Rows a sale depends on are changed conditionally or under a row lock, so two sellers cannot sell the same phone
 * and a payment cannot slip into a shift that is being closed.
 */
import type { CashMove, Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { tashkentDayStart } from "./payment-due";

export type PayMethod = "CASH" | "CARD" | "TRANSFER";
export const PAY_METHODS: PayMethod[] = ["CASH", "CARD", "TRANSFER"];

/** A refusal the person at the counter should read. */
export class ShopError extends Error {}

type Tx = Prisma.TransactionClient;
interface Place {
  storeId: string;
  branchId: string | null;
}

export const NO_SHIFT = "Kassa smenasi ochilmagan. Avval smenani oching.";
// shortcut: the page gets this many rows and searches them in the browser; add server search when a store holds more.
const MAX_STOCK = 1000;
const MAX_SALES = 200;

const openKey = (p: Place) => `${p.storeId}:${p.branchId ?? "main"}`;
const stockKey = (storeId: string, imei: string | null) => (imei ? `${storeId}:${imei}` : null);
const isDuplicate = (err: unknown) => (err as { code?: string } | null)?.code === "P2002";

/** The open shift of this shop, locked until the transaction ends. */
async function lockShift(tx: Tx, place: Place): Promise<string | null> {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Shift" WHERE "openKey" = ${openKey(place)} FOR UPDATE`;
  return rows[0]?.id ?? null;
}

export async function addMove(tx: Tx, place: Place, move: Pick<CashMove, "kind" | "method" | "amount" | "note" | "author">): Promise<boolean> {
  const shiftId = await lockShift(tx, place);
  if (!shiftId) return false;
  await tx.cashMove.create({ data: { ...move, storeId: place.storeId, shiftId } });
  return true;
}

// ─── Branches ─────────────────────────────────────────────────────────────────

export async function isOwnBranch(storeId: string, branchId: string | null): Promise<boolean> {
  return branchId === null || (await prisma.branch.count({ where: { id: branchId, storeId } })) === 1;
}

export async function addBranch(storeId: string, name: string): Promise<void> {
  await prisma.branch.create({ data: { storeId, name } });
}

// ─── Stock ────────────────────────────────────────────────────────────────────

export interface NewStock {
  model: string;
  imei: string | null;
  imei2: string | null;
  cost: number;
  price: number;
  qty: number;
  supplier: string | null;
}

export async function addStock(place: Place, item: NewStock): Promise<void> {
  try {
    await prisma.stockItem.create({ data: { ...item, ...place, stockKey: stockKey(place.storeId, item.imei) } });
  } catch (err) {
    if (isDuplicate(err)) throw new ShopError("Bu IMEI omborda bor");
    throw err;
  }
}

export async function setStockPrice(storeId: string, itemId: string, price: number): Promise<void> {
  const { count } = await prisma.stockItem.updateMany({ where: { id: itemId, storeId }, data: { price } });
  if (count === 0) throw new ShopError("Tovar topilmadi");
}

/** Moves the whole row to another branch. */
export async function moveStock(storeId: string, itemId: string, branchId: string | null): Promise<void> {
  if (!(await isOwnBranch(storeId, branchId))) throw new ShopError("Filial topilmadi");
  const { count } = await prisma.stockItem.updateMany({ where: { id: itemId, storeId, qty: { gt: 0 } }, data: { branchId } });
  if (count === 0) throw new ShopError("Tovar topilmadi");
}

/** A row entered by mistake; goods that were ever sold stay for the history. */
export async function removeStock(storeId: string, itemId: string): Promise<void> {
  const { count } = await prisma.stockItem.deleteMany({ where: { id: itemId, storeId, sales: { none: {} } } });
  if (count === 0) throw new ShopError("Bu tovar sotilgan, uni o'chirib bo'lmaydi");
}

// ─── Sales ────────────────────────────────────────────────────────────────────

/** Takes `qty` pieces off the shelf, or refuses when somebody else just did. */
async function takeStock(tx: Tx, storeId: string, itemId: string, qty: number): Promise<void> {
  const { count } = await tx.stockItem.updateMany({ where: { id: itemId, storeId, qty: { gte: qty } }, data: { qty: { decrement: qty } } });
  if (count === 0) throw new ShopError("Omborda bu tovar yetarli emas");
  await tx.stockItem.updateMany({ where: { id: itemId, qty: 0 }, data: { stockKey: null } });
}

export async function sellForCash(
  place: Place,
  sale: { itemId: string; qty: number; price: number; method: PayMethod; seller: string; sellerId?: string; canDiscount: boolean }
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const item = await tx.stockItem.findFirst({ where: { id: sale.itemId, storeId: place.storeId, branchId: place.branchId } });
    if (!item) throw new ShopError("Tovar bu filial omborida yo'q");
    if (!sale.canDiscount && sale.price < item.price) throw new ShopError("Belgilangan narxdan arzon sotishga faqat do'kon egasi ruxsat beradi");
    const total = sale.price * sale.qty;
    const note = sale.qty > 1 ? `${item.model} × ${sale.qty}` : item.model;
    if (!(await addMove(tx, place, { kind: "SALE", method: sale.method, amount: total, note, author: sale.seller }))) throw new ShopError(NO_SHIFT);
    await takeStock(tx, place.storeId, item.id, sale.qty);
    await tx.sale.create({
      data: { ...place, itemId: item.id, kind: "CASH", model: item.model, imei: item.imei, qty: sale.qty, price: sale.price, cost: item.cost, method: sale.method, seller: sale.seller, sellerId: sale.sellerId },
    });
  });
}

/** Gives the money back from the shop's open shift and puts the goods back on the shelf. */
export async function returnSale(storeId: string, saleId: string, author: string): Promise<void> {
  try {
    await prisma.$transaction(async (tx) => {
      const sale = await tx.sale.findFirst({ where: { id: saleId, storeId, kind: "CASH" } });
      if (!sale) throw new ShopError("Sotuv topilmadi");
      const { count } = await tx.sale.updateMany({ where: { id: sale.id, returnedAt: null }, data: { returnedAt: new Date() } });
      if (count === 0) throw new ShopError("Bu sotuv allaqachon qaytarilgan");
      const move = { kind: "RETURN", method: sale.method ?? "CASH", amount: -sale.price * sale.qty, note: `Qaytarildi: ${sale.model}`, author };
      if (!(await addMove(tx, { storeId, branchId: sale.branchId }, move))) throw new ShopError(NO_SHIFT);
      await tx.stockItem.update({ where: { id: sale.itemId }, data: { qty: { increment: sale.qty }, stockKey: stockKey(storeId, sale.imei) } });
    });
  } catch (err) {
    if (isDuplicate(err)) throw new ShopError("Bu IMEI omborda bor");
    throw err;
  }
}

/** An installment sale: takes the phone off the shelf (when it was in stock) and the down payment into the open till. */
export async function bookInstallmentSale(
  place: Place,
  sale: { deviceId: string; imei: string; model: string; debt: number; downPayment: number; seller: string; sellerId?: string }
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    if (sale.downPayment > 0) {
      await addMove(tx, place, { kind: "DOWN_PAYMENT", method: "CASH", amount: sale.downPayment, note: sale.model, author: sale.seller });
    }
    const item = await tx.stockItem.findFirst({ where: { storeId: place.storeId, qty: { gt: 0 }, OR: [{ imei: sale.imei }, { imei2: sale.imei }] } });
    if (!item) return;
    await takeStock(tx, place.storeId, item.id, 1);
    await tx.sale.create({
      data: {
        storeId: place.storeId, branchId: item.branchId, itemId: item.id, kind: "INSTALLMENT", model: item.model, imei: item.imei,
        deviceId: sale.deviceId, qty: 1, price: sale.debt + sale.downPayment, cost: item.cost, seller: sale.seller, sellerId: sale.sellerId,
      },
    });
  });
}

/** An installment paid at the counter (or that entry undone: `amount` below zero). Stores that keep no till are left alone. */
export async function bookCounterPayment(place: Place, amount: number, note: string, author: string): Promise<void> {
  if (amount === 0) return;
  await prisma.$transaction((tx) => addMove(tx, place, { kind: "INSTALLMENT", method: "CASH", amount, note, author }));
}

// ─── Till ─────────────────────────────────────────────────────────────────────

export async function openShift(place: Place, openingCash: number, openedBy: string): Promise<void> {
  try {
    await prisma.shift.create({ data: { ...place, openKey: openKey(place), openingCash, openedBy } });
  } catch (err) {
    if (isDuplicate(err)) throw new ShopError("Smena allaqachon ochiq");
    throw err;
  }
}

/** `amount` above zero puts cash in, below zero takes it out. With `category` the money taken is also an expense. */
export async function moveCash(place: Place, amount: number, note: string, author: string, category: string | null = null): Promise<void> {
  const move = { kind: amount > 0 ? "IN" : "OUT", method: "CASH", amount, note, author };
  await prisma.$transaction(async (tx) => {
    if (!(await addMove(tx, place, move))) throw new ShopError(NO_SHIFT);
    if (category && amount < 0) {
      await tx.expense.create({ data: { storeId: place.storeId, category, amount: -amount, note, author, spentOn: new Date(), isFromTill: true } });
    }
  });
}

export async function closeShift(place: Place, countedCash: number, closedBy: string): Promise<{ expected: number; counted: number }> {
  return prisma.$transaction(async (tx) => {
    const id = await lockShift(tx, place);
    if (!id) throw new ShopError(NO_SHIFT);
    const shift = await tx.shift.findUniqueOrThrow({ where: { id } });
    const cash = await tx.cashMove.aggregate({ _sum: { amount: true }, where: { shiftId: id, method: "CASH" } });
    const expected = shift.openingCash + (cash._sum.amount ?? 0);
    await tx.shift.update({ where: { id }, data: { openKey: null, closedAt: new Date(), closedBy, countedCash, expectedCash: expected } });
    return { expected, counted: countedCash };
  });
}

// ─── The page ─────────────────────────────────────────────────────────────────

/** Everything the shop page shows for one branch. Cost and past shifts only for the owner. */
export async function shopState(place: Place, isOwner: boolean, now = Date.now()) {
  const { storeId, branchId } = place;
  const [branches, stock, sales, shift, closedShifts] = await Promise.all([
    prisma.branch.findMany({ where: { storeId }, orderBy: { createdAt: "asc" }, select: { id: true, name: true } }),
    prisma.stockItem.findMany({ where: { storeId, branchId, qty: { gt: 0 } }, orderBy: { createdAt: "desc" }, take: MAX_STOCK }),
    prisma.sale.findMany({ where: { storeId, branchId }, orderBy: { createdAt: "desc" }, take: MAX_SALES }),
    prisma.shift.findUnique({ where: { openKey: openKey(place) }, include: { moves: { orderBy: { createdAt: "desc" } } } }),
    isOwner ? prisma.shift.findMany({ where: { storeId, branchId, closedAt: { not: null } }, orderBy: { closedAt: "desc" }, take: 30 }) : [],
  ]);
  const today = sales.filter((s) => !s.returnedAt && s.createdAt.getTime() >= tashkentDayStart(now));
  const sumOf = (method: PayMethod) => shift?.moves.filter((m) => m.method === method).reduce((sum, m) => sum + m.amount, 0) ?? 0;
  return {
    branches,
    stock: stock.map((i) => ({
      id: i.id, model: i.model, imei: i.imei, imei2: i.imei2, price: i.price, qty: i.qty, supplier: isOwner ? i.supplier : null, cost: isOwner ? i.cost : null,
    })),
    sales: sales.map((s) => ({
      id: s.id, kind: s.kind, model: s.model, imei: s.imei, qty: s.qty, price: s.price, method: s.method, seller: s.seller,
      isReturned: s.returnedAt !== null, createdAt: s.createdAt.toISOString(), profit: isOwner ? (s.price - s.cost) * s.qty : null,
    })),
    today: { count: today.length, sum: today.reduce((sum, s) => sum + s.price * s.qty, 0) },
    shift: shift && {
      openedBy: shift.openedBy,
      openedAt: shift.openedAt.toISOString(),
      openingCash: shift.openingCash,
      cash: shift.openingCash + sumOf("CASH"),
      card: sumOf("CARD"),
      transfer: sumOf("TRANSFER"),
      moves: shift.moves.map((m) => ({ id: m.id, kind: m.kind, method: m.method, amount: m.amount, note: m.note, author: m.author, createdAt: m.createdAt.toISOString() })),
    },
    closedShifts: closedShifts.map((s) => ({
      id: s.id, openedAt: s.openedAt.toISOString(), closedAt: s.closedAt!.toISOString(), closedBy: s.closedBy, expected: s.expectedCash ?? 0, counted: s.countedCash ?? 0,
    })),
  };
}

export type ShopState = Awaited<ReturnType<typeof shopState>>;
