import { effectivePaymentStatus } from "@/lib/payment-due";
import { Loader2, MapPin, Smartphone, Trash2 } from "lucide-react";
import { DEVICE_STATUS, Modal } from "@/components/ui";
import { ContractBlock } from "./ContractBlock";
import { MarkPaidButton } from "./MarkPaidButton";
import {
  commandLabel, commandTone, formatMoney, mapsHref, paymentStatus, timeAgo, type CommandLog, type Device, type PaymentSchedule,
} from "./model";

const LINK_BTN = "btn-secondary px-3 text-xs";

function LoadingLine() {
  return (
    <p className="flex items-center gap-2 text-xs text-muted">
      <Loader2 aria-hidden className="h-3.5 w-3.5 animate-spin" /> Yuklanmoqda...
    </p>
  );
}

export function DeviceDetailModal({ device, payments, commands, isLoading, busyId, canSell, canDelete, onMarkPaid, onDelete, onClose }: {
  device: Device;
  payments: PaymentSchedule[];
  commands: CommandLog[];
  isLoading: boolean;
  busyId: string | null;
  canSell: boolean;
  canDelete: boolean;
  onMarkPaid: (schedule: PaymentSchedule) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const facts = [
    { label: "Mijoz ismi", value: device.customerName },
    { label: "Telefon", value: device.customerPhone },
    { label: "Model", value: device.model },
    { label: "IMEI", value: device.imei, mono: true },
    { label: "Platforma", value: device.platform },
    { label: "Status", value: DEVICE_STATUS[device.status].label },
    { label: "Sotilgan sana", value: new Date(device.createdAt).toLocaleDateString("ru-RU", { timeZone: "Asia/Tashkent" }), mono: true },
    { label: "Umumiy narx", value: formatMoney(device.totalDebt + (device.downPayment ?? 0)), mono: true },
    { label: "Boshlang'ich to'lov", value: formatMoney(device.downPayment ?? 0), mono: true },
    { label: "Umumiy nasiya", value: formatMoney(device.totalDebt), mono: true },
    { label: "To'langan", value: formatMoney(device.paidAmount), mono: true },
    { label: "Qoldiq", value: formatMoney(Math.max(0, device.totalDebt - device.paidAmount)), mono: true },
  ];
  const isDeleting = busyId === device.id;

  return (
    <Modal title={`${device.customerName} — Qurilma tafsiloti`} icon={Smartphone} onClose={onClose} size="max-w-3xl">
      <div className="space-y-6">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 rounded-2xl bg-surface-2 p-4 text-sm sm:grid-cols-3">
          {facts.map(({ label, value, mono }) => (
            <div key={label} className="min-w-0">
              <dt className="text-xs text-muted">{label}</dt>
              <dd className={`break-words font-semibold text-ink ${mono ? "font-mono text-[13px]" : ""}`}>{value}</dd>
            </div>
          ))}
        </dl>

        {device.latitude !== null && device.longitude !== null && (
          <div className="rounded-2xl border border-line p-4">
            <p className="mb-2 text-xs font-semibold text-muted">GPS Joylashuv</p>
            <div className="flex flex-wrap items-center gap-3">
              <p className="font-mono text-xs text-ink">
                {device.latitude.toFixed(6)}, {device.longitude.toFixed(6)}
              </p>
              <a href={mapsHref(device.latitude, device.longitude)} target="_blank" rel="noopener noreferrer" className={LINK_BTN}>
                <MapPin aria-hidden className="h-4 w-4 text-ok" />
                Google Maps
              </a>
              <a
                href={`https://yandex.uz/maps/?ll=${device.longitude},${device.latitude}&z=16&pt=${device.longitude},${device.latitude},pm2rdl`}
                target="_blank"
                rel="noopener noreferrer"
                className={LINK_BTN}
              >
                <MapPin aria-hidden className="h-4 w-4 text-warn" />
                Yandex Maps
              </a>
            </div>
          </div>
        )}

        {canSell && <ContractBlock key={device.id} device={device} />}

        <div>
          <h3 className="mb-2 text-base font-semibold text-ink">To&apos;lov jadvali</h3>
          {isLoading ? (
            <LoadingLine />
          ) : payments.length === 0 ? (
            <p className="text-xs text-muted">To&apos;lov jadvali mavjud emas.</p>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-line">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-line bg-surface-2 text-left text-muted">
                    {["Sana", "Summa", "Status", "To'langan", "Manba", ""].map((h) => (
                      <th key={h} className="whitespace-nowrap px-3 py-2 font-semibold">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {payments.map((p) => {
                    const status = paymentStatus(effectivePaymentStatus(p));
                    return (
                      <tr key={p.id}>
                        <td className="px-3 py-2 text-ink">{new Date(p.dueDate).toLocaleDateString("ru-RU", { timeZone: "Asia/Tashkent" })}</td>
                        <td className="whitespace-nowrap px-3 py-2 font-mono font-semibold text-ink">{formatMoney(p.amount)}</td>
                        <td className="px-3 py-2"><span className={status.cls}>{status.label}</span></td>
                        <td className="px-3 py-2 text-muted">{p.paidAt ? new Date(p.paidAt).toLocaleDateString("ru-RU", { timeZone: "Asia/Tashkent" }) : "—"}</td>
                        <td className="px-3 py-2 text-muted">{p.provider ?? "—"}</td>
                        <td className="px-3 py-1 text-right">
                          {p.status !== "PAID" && <MarkPaidButton busy={busyId === p.id} onClick={() => onMarkPaid(p)} />}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div>
          <h3 className="mb-2 text-base font-semibold text-ink">Buyruqlar jurnali</h3>
          {isLoading ? (
            <LoadingLine />
          ) : commands.length === 0 ? (
            <p className="text-xs text-muted">Hali buyruq yuborilmagan.</p>
          ) : (
            <ul className="divide-y divide-line rounded-2xl border border-line">
              {commands.slice(0, 15).map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`font-semibold ${commandTone(c.command)}`}>{commandLabel(c.command)}</span>
                    <span className="text-muted">{c.issuedBy}</span>
                    {c.executedAt ? (
                      <span className="badge-active">✓ Bajarildi</span>
                    ) : (
                      <span className="badge-warning">Kutilmoqda</span>
                    )}
                  </div>
                  <time className="text-muted">{timeAgo(c.createdAt)}</time>
                </li>
              ))}
            </ul>
          )}
        </div>

        {canDelete && <div className="border-t border-line pt-4">
          <button type="button" disabled={isDeleting} onClick={onDelete} className="btn-danger">
            {isDeleting ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <Trash2 aria-hidden className="h-4 w-4" />}
            Qurilmani o&apos;chirish
          </button>
        </div>}
      </div>
    </Modal>
  );
}
