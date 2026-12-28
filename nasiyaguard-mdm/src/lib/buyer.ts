import { effectivePaymentStatus } from "./payment-due";
import { prisma } from "./prisma";
import { getStoreById, toStoredDevice, toStoredSchedule, withDb, type StoredDevice, type StoredPaymentSchedule } from "./store";
import { getStoreGateway, payLinks } from "./store-gateway";
import { storeLogoPath } from "./store-logo";

/** What was bought, for how much, and what has been paid when. `price` is the down payment plus the debt. */
export interface InstallmentTerms {
  soldAt: string;
  price: number;
  downPayment: number;
  totalDebt: number;
  paidAmount: number;
  remaining: number;
  schedule: { dueDate: string; amount: number; status: string; paidAt: string | null }[];
}

/**
 * What a buyer sees of their own installments in the IMEI app: per phone the store, the debt left, the
 * schedule and links to pay the next sum to the store's own Payme / Click. Never the location or commands.
 */
export interface BuyerInstallment extends InstallmentTerms {
  id: string;
  model: string;
  imei: string;
  storeName: string;
  storePhone: string;
  status: StoredDevice["status"];
  next: { dueDate: string; amount: number; overdue: boolean } | null;
  pay: { payme: string | null; click: string | null };
}

const webOrigin = () => (process.env.IMEI_WEB_URL || "https://imei.temdon.uz").replace(/\/$/, "");

const plansOf = (deviceIds: string[]) =>
  withDb<StoredPaymentSchedule[]>(
    async () => (await prisma.paymentSchedule.findMany({ where: { deviceId: { in: deviceIds } }, orderBy: { dueDate: "asc" } })).map(toStoredSchedule),
    (db) => db.paymentSchedules.filter((s) => deviceIds.includes(s.deviceId)).sort((a, b) => a.dueDate.localeCompare(b.dueDate))
  );

function termsOf(d: StoredDevice, plans: StoredPaymentSchedule[], now: number): InstallmentTerms {
  const downPayment = d.downPayment ?? 0;
  return {
    soldAt: d.createdAt,
    price: downPayment + d.totalDebt,
    downPayment,
    totalDebt: d.totalDebt,
    paidAmount: d.paidAmount,
    remaining: Math.max(0, d.totalDebt - d.paidAmount),
    schedule: plans
      .filter((s) => s.deviceId === d.id)
      .map((s) => ({ dueDate: s.dueDate, amount: s.amount, status: effectivePaymentStatus(s, now), paidAt: s.paidAt })),
  };
}

/** The same terms for the agent on the phone itself: only this phone's, without the buyer's name or number. */
export async function phoneInstallment(device: StoredDevice, now = Date.now()) {
  const [store, plans, storeLogo] = await Promise.all([getStoreById(device.storeId), plansOf([device.id]), storeLogoPath(device.storeId)]);
  return { model: device.model, storeName: store?.name ?? "", storePhone: store?.phone ?? "", storeLogo, ...termsOf(device, plans, now) };
}

/** `phone` is "+998XXXXXXXXX", the number the IMEI app checked by SMS; devices are stored in that form. */
export async function buyerInstallments(phone: string, now = Date.now()): Promise<BuyerInstallment[]> {
  const devices = await withDb<StoredDevice[]>(
    async () => (await prisma.device.findMany({ where: { customerPhone: phone }, orderBy: { createdAt: "desc" }, take: 20 })).map(toStoredDevice),
    (db) => db.devices.filter((d) => d.customerPhone === phone)
  );
  const plans = await plansOf(devices.map((d) => d.id));

  return Promise.all(
    devices.map(async (d) => {
      const [store, gateway] = await Promise.all([getStoreById(d.storeId), getStoreGateway(d.storeId)]);
      const terms = termsOf(d, plans, now);
      const { remaining } = terms;
      const due = terms.schedule.find((s) => s.status !== "PAID");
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
        ...terms,
        next: due ? { dueDate: due.dueDate, amount, overdue: due.status === "OVERDUE" } : null,
        pay: amount > 0 ? payLinks(gateway, d.imei, amount, `${webOrigin()}/my-phones?paid=1`) : { payme: null, click: null },
      };
    })
  );
}
