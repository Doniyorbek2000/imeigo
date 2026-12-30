import type { DeviceStatus } from "@/components/ui";

export interface Device {
  id: string;
  imei: string;
  serialNumber: string;
  model: string;
  platform: string;
  enrollmentCode: string;
  customerName: string;
  customerPhone: string;
  status: DeviceStatus;
  totalDebt: number;
  paidAmount: number;
  downPayment?: number;
  createdAt: string;
  lastSeen: string | null;
  batteryPercent: number | null;
  latitude: number | null;
  longitude: number | null;
  lockMessage: string | null;
  isProtected?: boolean | null;
  storeId: string;
}

export interface PaymentSchedule {
  id: string;
  deviceId: string;
  dueDate: string;
  amount: number;
  status: string;
  paidAt: string | null;
  provider: string | null;
}

export interface CommandLog {
  id: string;
  deviceId: string;
  command: string;
  issuedBy: string;
  executedAt: string | null;
  createdAt: string;
}

export interface DashboardData {
  devices: Device[];
  schedules: PaymentSchedule[];
  commands: CommandLog[];
  /** Role of the signed-in person now (may differ from an old session). */
  role: string;
  /** The signed-in admin's store; unverified stores cannot add phones yet. */
  store: { name: string; isVerified: boolean; licenseCredits: number; autoLockDays?: number | null; autoNotices?: boolean } | null;
}

export type DeviceCommand = "LOCK" | "UNLOCK" | "SEND_REMINDER" | "GET_LOCATION";

// Chrome's uz ICU data groups with commas; ru-RU gives the space grouping (3 000 000) used locally.
const MONEY = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });

export function formatMoney(n: number): string {
  return `${MONEY.format(n)} so'm`;
}

export function timeAgo(iso: string | null): string {
  if (!iso) return "—";
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "Hozir";
  if (mins < 60) return `${mins} daq. oldin`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} soat oldin`;
  return `${Math.floor(hrs / 24)} kun oldin`;
}

export function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

export function mapsHref(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
}

/** Payment status chip: label + badge class (never colour alone). */
export function paymentStatus(status: string): { label: string; cls: string } {
  if (status === "PAID") return { label: "To'landi", cls: "badge-active" };
  if (status === "OVERDUE") return { label: "Muddati o'tdi", cls: "badge-locked" };
  return { label: "Kutilmoqda", cls: "badge-warning" };
}

const COMMAND_LABELS: Record<string, string> = {
  LOCK: "Bloklash", UNLOCK: "Ochish", SEND_REMINDER: "Eslatma", GET_LOCATION: "Joylashuv so'rovi",
};

export const commandLabel = (command: string) => COMMAND_LABELS[command] ?? command;

export function commandTone(command: string): string {
  if (command === "LOCK") return "text-bad";
  if (command === "UNLOCK") return "text-ok";
  if (command === "GET_LOCATION") return "text-warn";
  return "text-accent-ink";
}
