import { effectivePaymentStatus } from "./payment-due";
import { prisma } from "./prisma";
import { getStoreById, toStoredDevice, toStoredSchedule, withDb, type StoredDevice, type StoredPaymentSchedule } from "./store";
import { getStoreGateway, payLinks } from "./store-gateway";

/**
 * What a buyer sees of their own installments in the IMEI app: per phone the store, the debt left, the
 * schedule and links to pay the next sum to the store's own Payme / Click. Never the location or commands.
 */
export interface BuyerInstallment {
  id: string;
  model: string;
  imei: string;
  storeName: string;
  storePhone: string;
  status: StoredDevice["status"];
  totalDebt: number;
  paidAmount: number;
  remaining: number;
  next: { dueDate: string; amount: number; overdue: boolean } | null;
  schedule: { dueDate: string; amount: number; status: string }[];
  pay: { payme: string | null; click: string | null };
}

const webOrigin = () => (process.env.IMEI_WEB_URL || "https://imei.temdon.uz").replace(/\/$/, "");

/** `phone` is "+998XXXXXXXXX", the number the IMEI app checked by SMS; devices are stored in that form. */
export async function buyerInstallments(phone: string, now = Date.now()): Promise<BuyerInstallment[]> {
  const { devices, schedules } = await withDb<{ devices: StoredDevice[]; schedules: StoredPaymentSchedule[] }>(
    async () => {
      const rows = await prisma.device.findMany({ where: { customerPhone: phone }, orderBy: { createdAt: "desc" }, take: 20 });
      const plans = await prisma.paymentSchedule.findMany({ where: { deviceId: { in: rows.map((d) => d.id) } }, orderBy: { dueDate: "asc" } });
      return { devices: rows.map(toStoredDevice), schedules: plans.map(toStoredSchedule) };
    },
    (db) => {
      const mine = db.devices.filter((d) => d.customerPhone === phone);
      const ids = new Set(mine.map((d) => d.id));
      return { devices: mine, schedules: db.paymentSchedules.filter((s) => ids.has(s.deviceId)).sort((a, b) => a.dueDate.localeCompare(b.dueDate)) };
    }
  );

  return Promise.all(
    devices.map(async (d) => {
      const [store, gateway] = await Promise.all([getStoreById(d.storeId), getStoreGateway(d.storeId)]);
      const plan = schedules.filter((s) => s.deviceId === d.id).map((s) => ({ dueDate: s.dueDate, amount: s.amount, status: effectivePaymentStatus(s, now) }));
      const remaining = Math.max(0, d.totalDebt - d.paidAmount);
      const due = plan.find((s) => s.status !== "PAID");
      // The gateways refuse more than the debt left, so the last payment is capped at it.
      // A debt with no open entry (e.g. enrolled without a plan) can still be paid in full.
      const amount = due ? Math.min(due.amount, remaining) : remaining;
      return {
        id: d.id,
        model: d.model,
        imei: d.imei,
        storeName: store?.name ?? "",
        storePhone: store?.phone ?? "",
        status: d.status,
        totalDebt: d.totalDebt,
        paidAmount: d.paidAmount,
        remaining,
        next: due ? { dueDate: due.dueDate, amount, overdue: due.status === "OVERDUE" } : null,
        schedule: plan,
        pay: amount > 0 ? payLinks(gateway, d.imei, amount, `${webOrigin()}/my-phones?paid=1`) : { payme: null, click: null },
      };
    })
  );
}
