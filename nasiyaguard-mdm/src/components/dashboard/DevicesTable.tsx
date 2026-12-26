import { effectivePaymentStatus } from "@/lib/payment-due";
import { BatteryLow, BatteryMedium, Bell, Eye, Loader2, Lock, LockOpen, MapPin, QrCode } from "lucide-react";
import { BASE_PATH } from "@/lib/base-path";
import { StatusBadge } from "@/components/ui";
import { TBODY, TD, TH, THEAD_ROW } from "@/components/PanelShell";
import { formatMoney, mapsHref, telHref, timeAgo, type Device, type DeviceCommand, type PaymentSchedule } from "./model";

const ACTION = "btn-secondary min-w-11 px-3 text-xs";
const HEADERS = ["Mijoz", "IMEI / Model", "Nasiya holati", "Batareya", "Oxirgi aloqa", "Status", "Amallar"];

export function DevicesTable({ devices, schedules, busyId, onDetail, onQr, onCommand, onLock }: {
  devices: Device[];
  schedules: PaymentSchedule[];
  busyId: string | null;
  onDetail: (d: Device) => void;
  onQr: (deviceId: string) => void;
  onCommand: (d: Device, command: DeviceCommand) => void;
  onLock: (d: Device) => void;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="stack-table w-full min-w-[56rem] text-sm">
        <thead>
          <tr className={THEAD_ROW}>
            {HEADERS.map((h) => (
              <th key={h} scope="col" className={TH}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className={TBODY}>
          {devices.map((d) => {
            const overdue = schedules.filter((s) => s.deviceId === d.id && effectivePaymentStatus(s) === "OVERDUE").length;
            const isBusy = busyId === d.id;
            const isLowBattery = d.batteryPercent !== null && d.batteryPercent < 20;
            const BatteryIcon = isLowBattery ? BatteryLow : BatteryMedium;
            return (
              <tr key={d.id} className={`transition-colors hover:bg-surface-2/60 ${isBusy ? "opacity-60" : ""}`}>
                <td data-full className={TD}>
                  <p className="font-semibold text-ink">{d.customerName}</p>
                  <a href={telHref(d.customerPhone)} className="text-xs text-muted hover:text-accent-ink">
                    {d.customerPhone}
                  </a>
                </td>
                <td data-label="IMEI / Model" className={TD}>
                  <p className="font-mono text-[13px] text-ink">{d.imei}</p>
                  <p className="text-xs text-muted">{d.model}</p>
                </td>
                <td data-label="Nasiya holati" className={`whitespace-nowrap ${TD}`}>
                  <p className="font-mono text-[13px] text-ink">{formatMoney(d.totalDebt - d.paidAmount)} qoldi</p>
                  {overdue > 0 && <p className="text-xs font-semibold text-bad">{overdue} ta to&apos;lov muddati o&apos;tgan</p>}
                </td>
                <td data-label="Batareya" className={TD}>
                  {d.batteryPercent !== null ? (
                    <span className={`inline-flex items-center gap-1 font-mono text-xs ${isLowBattery ? "font-semibold text-bad" : "text-ink"}`}>
                      <BatteryIcon aria-hidden className="h-4 w-4" />
                      {d.batteryPercent}%
                    </span>
                  ) : (
                    <span className="text-xs text-muted">—</span>
                  )}
                </td>
                <td data-label="Oxirgi aloqa" className={`whitespace-nowrap text-xs text-muted ${TD}`}>
                  {d.lastSeen ? <time dateTime={d.lastSeen}>{timeAgo(d.lastSeen)}</time> : <span className="font-semibold text-warn-ink">Hali ulanmagan</span>}
                </td>
                <td data-label="Status" className={`whitespace-nowrap ${TD}`}>
                  <StatusBadge status={d.status} />
                </td>
                <td data-full className={TD}>
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" onClick={() => onDetail(d)} className={ACTION} title="Batafsil ko'rish" aria-label="Batafsil ko'rish">
                      <Eye aria-hidden className="h-4 w-4" />
                    </button>
                    {d.platform === "ANDROID" && d.status !== "PAID_OFF" && (
                      <button type="button" disabled={isBusy} onClick={() => onQr(d.id)} className={ACTION}>
                        <QrCode aria-hidden className="h-4 w-4" />
                        QR
                      </button>
                    )}
                    {d.platform === "IOS" && d.status !== "PAID_OFF" && (
                      <a
                        href={`${BASE_PATH}/api/provisioning/ios?deviceId=${encodeURIComponent(d.id)}`}
                        download={`nasiyaguard-${d.customerName.replace(/\s+/g, "-")}.mobileconfig`}
                        className={ACTION}
                      >
                        <QrCode aria-hidden className="h-4 w-4" />
                        iOS profil
                      </a>
                    )}
                    {d.status !== "LOCKED" && d.status !== "PAID_OFF" && (
                      <>
                        <button type="button" disabled={isBusy} onClick={() => onCommand(d, "SEND_REMINDER")} className={ACTION} title="To'lov eslatmasi yuborish" aria-label="To'lov eslatmasi yuborish">
                          <Bell aria-hidden className="h-4 w-4" />
                        </button>
                        <button type="button" disabled={isBusy} onClick={() => onCommand(d, "GET_LOCATION")} className={ACTION} title="Joylashuvni olish" aria-label="Joylashuvni olish">
                          <MapPin aria-hidden className="h-4 w-4" />
                        </button>
                        <button type="button" disabled={isBusy} onClick={() => onLock(d)} className="btn-danger px-3 text-xs">
                          {isBusy ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <Lock aria-hidden className="h-4 w-4" />}
                          Bloklash
                        </button>
                      </>
                    )}
                    {d.status === "LOCKED" && (
                      <button type="button" disabled={isBusy} onClick={() => onCommand(d, "UNLOCK")} className="btn-success px-3 text-xs">
                        {isBusy ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <LockOpen aria-hidden className="h-4 w-4" />}
                        Ochish
                      </button>
                    )}
                    {d.latitude !== null && d.longitude !== null && (
                      <a
                        href={mapsHref(d.latitude, d.longitude)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={ACTION}
                        title="Google Maps'da ochish"
                        aria-label="Google Maps'da ochish"
                      >
                        <MapPin aria-hidden className="h-4 w-4 text-ok" />
                      </a>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
