import { effectivePaymentStatus } from "@/lib/payment-due";
import { TBODY, TD, TH, THEAD_ROW } from "@/components/PanelShell";
import { MarkPaidButton } from "./MarkPaidButton";
import { formatMoney, paymentStatus, telHref, type Device, type PaymentSchedule } from "./model";

const HEADERS = ["Mijoz", "Qurilma", "Muddati", "Summa", "Status", ""];

export function ScheduleTable({ schedules, devices, busyId, onMarkPaid }: {
  schedules: PaymentSchedule[];
  devices: Device[];
  busyId: string | null;
  onMarkPaid: (device: Device, schedule: PaymentSchedule) => void;
}) {
  const rows = [...schedules].sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 50);
  return (
    <div className="overflow-x-auto">
      <table className="stack-table w-full min-w-[48rem] text-sm">
        <thead>
          <tr className={THEAD_ROW}>
            {HEADERS.map((h) => (
              <th key={h} scope="col" className={TH}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className={TBODY}>
          {rows.map((s) => {
            const device = devices.find((d) => d.id === s.deviceId);
            const effective = effectivePaymentStatus(s);
            const isOverdue = effective === "OVERDUE";
            const isPaid = s.status === "PAID";
            const status = paymentStatus(effective);
            return (
              <tr key={s.id} className={`transition-colors hover:bg-surface-2/60 ${isOverdue ? "bg-bad-soft/40" : ""}`}>
                <td data-label="Mijoz" className={TD}>
                  <p className="font-semibold text-ink">{device?.customerName ?? "—"}</p>
                  {device && (
                    <a href={telHref(device.customerPhone)} className="text-xs text-muted hover:text-accent-ink">
                      {device.customerPhone}
                    </a>
                  )}
                </td>
                <td data-label="Qurilma" className={TD}>
                  <p className="text-xs text-ink">{device?.model ?? "—"}</p>
                  <p className="font-mono text-xs text-muted">{device?.imei.slice(0, 10)}...</p>
                </td>
                <td data-label="Muddati" className={`whitespace-nowrap ${TD}`}>
                  <time dateTime={s.dueDate} className="text-xs text-ink">
                    {new Date(s.dueDate).toLocaleDateString("uz-UZ", { year: "numeric", month: "short", day: "numeric" })}
                  </time>
                </td>
                <td data-label="Summa" className={`whitespace-nowrap font-mono text-[13px] font-semibold text-ink ${TD}`}>
                  {formatMoney(s.amount)}
                </td>
                <td data-label="Status" className={`whitespace-nowrap ${TD}`}>
                  <span className={status.cls}>{status.label}</span>
                </td>
                <td className={`whitespace-nowrap text-right ${TD}`}>
                  {!isPaid && device && <MarkPaidButton busy={busyId === s.id} onClick={() => onMarkPaid(device, s)} />}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
