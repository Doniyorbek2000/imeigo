"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { Bell, Calendar, ClipboardList, Clock, CreditCard, Image as ImageIcon, KeyRound, Loader2, Lock, PhoneCall, Plus, QrCode, RefreshCw, Smartphone } from "lucide-react";
import { BASE_PATH } from "@/lib/base-path";
import { can } from "@/lib/access-rules";
import { effectivePaymentStatus } from "@/lib/payment-due";
import { buildPlan, LEGAL_MAX_MONTHS, LEGAL_MAX_PRICE, MAX_MONTHS } from "@/lib/plan";
import { StoreAuthCard } from "@/components/StoreAuthCard";
import {
  DEVICE_STATUS, FullScreenLoader, Modal, NoticeBar, WrongRole,
  errorText, logout, type DeviceStatus, type Notice, type SessionUser,
} from "@/components/ui";
import { PanelSection, PanelShell, SectionMessage, StatTiles, type PanelNavItem } from "@/components/PanelShell";
import { DevicesTable } from "@/components/dashboard/DevicesTable";
import { ScheduleTable } from "@/components/dashboard/ScheduleTable";
import { DeviceDetailModal } from "@/components/dashboard/DeviceDetailModal";
import { RecentCommands } from "@/components/dashboard/RecentCommands";
import { AutoLockSettings } from "@/components/dashboard/AutoLockSettings";
import { CollectionsPanel } from "@/components/dashboard/CollectionsPanel";
import { NoticeSettings } from "@/components/dashboard/NoticeSettings";
import { GatewaySettings } from "@/components/dashboard/GatewaySettings";
import { LogoSettings } from "@/components/dashboard/LogoSettings";
import {
  formatMoney, type CommandLog, type DashboardData, type Device, type DeviceCommand, type PaymentSchedule,
} from "@/components/dashboard/model";

type QrData = { qrBase64: string; enrollmentCode: string; json: object };

const DEFAULT_LOCK_MESSAGE = "To'lov muddati o'tdi! Iltimos, do'kon bilan bog'laning.";
const EMPTY_ENROLL = {
  imei: "", imei2: "", serialNumber: "", model: "", platform: "ANDROID",
  customerName: "", customerPhone: "", totalDebt: "", downPayment: "0", months: "6", firstDue: "",
};
/** Written by HandoverPanel in the IMEGO web app (same origin). */
const SALE_IMEI_KEY = "imego-sale-imei";
/** Written together with the IMEI by the shop page. */
const SALE_MODEL_KEY = "imego-sale-model";
const PHONE_POLL_MS = 5000;
const IMEI_PATTERN = "\\d{15}";

const ENROLL_FIELDS: Array<{
  key: keyof typeof EMPTY_ENROLL;
  label: string;
  placeholder: string;
  optional?: boolean;
  props?: React.InputHTMLAttributes<HTMLInputElement>;
}> = [
  { key: "imei", label: "IMEI (15 raqam)", placeholder: "356938035643809", props: { inputMode: "numeric", pattern: IMEI_PATTERN, maxLength: 15, title: "15 ta raqam" } },
  { key: "imei2", label: "IMEI 2 (ikkinchi SIM, ixtiyoriy)", placeholder: "356938035643817", optional: true, props: { inputMode: "numeric", pattern: IMEI_PATTERN, maxLength: 15, title: "15 ta raqam" } },
  { key: "serialNumber", label: "Seriya raqami (ixtiyoriy)", placeholder: "SN-001", optional: true },
  { key: "model", label: "Model", placeholder: "Samsung Galaxy A54" },
  { key: "customerName", label: "Mijoz ismi", placeholder: "Jasur Toshmatov", props: { autoComplete: "off" } },
  { key: "customerPhone", label: "Mijoz telefoni", placeholder: "+998 90 123 45 67", props: { type: "tel", inputMode: "tel", autoComplete: "off" } },
  { key: "totalDebt", label: "Nasiya summasi (so'm)", placeholder: "4500000", props: { inputMode: "numeric", pattern: "\\d+", title: "Faqat raqam" } },
  { key: "downPayment", label: "Boshlang'ich to'lov, naqd (so'm)", placeholder: "0", props: { inputMode: "numeric", pattern: "\\d+", title: "Faqat raqam" } },
  { key: "months", label: "Necha oyga", placeholder: "6", props: { type: "number", min: 1, max: MAX_MONTHS, inputMode: "numeric" } },
  { key: "firstDue", label: "Birinchi to'lov sanasi", placeholder: "", props: { type: "date" } },
];

export default function DashboardPage() {
  const [session, setSession] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<DashboardData | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [qrData, setQrData] = useState<QrData | null>(null);
  const [showEnrollForm, setShowEnrollForm] = useState(false);
  const [enrollForm, setEnrollForm] = useState(EMPTY_ENROLL);
  const [enrollError, setEnrollError] = useState("");
  const [isEnrolling, setIsEnrolling] = useState(false);
  const [lockTarget, setLockTarget] = useState<Device | null>(null);
  const [lockText, setLockText] = useState(DEFAULT_LOCK_MESSAGE);
  const [detailSnapshot, setDetailDevice] = useState<Device | null>(null);
  // The open device follows reloads (status, paid amount, lock button) instead of a stale copy.
  const detailDevice = detailSnapshot ? (data?.devices.find((d) => d.id === detailSnapshot.id) ?? detailSnapshot) : null;
  const detailRequest = useRef(0);
  const [detailPayments, setDetailPayments] = useState<PaymentSchedule[]>([]);
  const [detailCommands, setDetailCommands] = useState<CommandLog[]>([]);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);

  useEffect(() => {
    fetch(`${BASE_PATH}/api/auth/me`)
      .then((r) => r.json())
      .then((d: { user?: SessionUser }) => setSession(d.user ?? null))
      .catch(() => setSession(null))
      .finally(() => setLoading(false));
  }, []);

  const loadData = useCallback(async () => {
    if (!session?.storeId) return;
    setIsRefreshing(true);
    try {
      const res = await fetch(`${BASE_PATH}/api/dashboard`);
      if (!res.ok) {
        setNotice({ tone: "error", text: `Ma'lumot yuklanmadi: ${await errorText(res)}` });
        return;
      }
      setData((await res.json()) as DashboardData);
    } catch {
      setNotice({ tone: "error", text: "Server bilan aloqa yo'q. Qayta urinib ko'ring." });
    } finally {
      setIsRefreshing(false);
    }
  }, [session]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Coming from IMEGO's "sold on installments" form: open the sale with the IMEI already typed there.
  const canEnroll = Boolean(data?.store?.isVerified && data.store.licenseCredits > 0);
  useEffect(() => {
    if (!canEnroll) return;
    const imei = sessionStorage.getItem(SALE_IMEI_KEY);
    if (imei === null) return;
    sessionStorage.removeItem(SALE_IMEI_KEY);
    setEnrollForm({ ...EMPTY_ENROLL, imei, model: sessionStorage.getItem(SALE_MODEL_KEY) ?? "" });
    sessionStorage.removeItem(SALE_MODEL_KEY);
    setShowEnrollForm(true);
  }, [canEnroll]);

  // While the setup QR is on screen, watch for the phone to report in.
  const isWaitingForPhone = Boolean(qrData && !data?.devices.find((d) => d.enrollmentCode === qrData.enrollmentCode)?.lastSeen);
  useEffect(() => {
    if (!isWaitingForPhone) return;
    const timer = setInterval(() => void loadData(), PHONE_POLL_MS);
    return () => clearInterval(timer);
  }, [isWaitingForPhone, loadData]);

  async function handleLogout() {
    await logout();
    setSession(null);
    setData(null);
    setNotice(null);
  }

  /** Cash paid at the counter: marks the entry PAID; the server also unlocks a locked device. */
  async function markPaid(device: Device, schedule: PaymentSchedule) {
    if (!confirm(`${device.customerName}: ${formatMoney(schedule.amount)} to'lov qabul qilinganini tasdiqlaysizmi?`)) return;
    setBusyId(schedule.id);
    try {
      const res = await fetch(`${BASE_PATH}/api/device/${encodeURIComponent(device.id)}/payments`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scheduleId: schedule.id, status: "PAID" }),
      });
      if (!res.ok) {
        setNotice({ tone: "error", text: `To'lov qayd etilmadi: ${await errorText(res)}` });
        return;
      }
      const result = (await res.json()) as { schedule: PaymentSchedule; device: { status: string }; unlocked: boolean };
      const extra = result.unlocked
        ? " Qurilma blokdan chiqarildi."
        : result.device.status === "PAID_OFF"
        ? " Nasiya to'liq yopildi."
        : "";
      setNotice({ tone: "ok", text: `${device.customerName}: ${formatMoney(schedule.amount)} to'lov qayd etildi.${extra}` });
      setDetailPayments((list) => list.map((p) => (p.id === result.schedule.id ? result.schedule : p)));
      await loadData();
    } catch {
      setNotice({ tone: "error", text: "Server bilan aloqa yo'q. To'lov qayd etilmadi." });
    } finally {
      setBusyId(null);
    }
  }

  async function sendCommand(device: Device, command: DeviceCommand, lockMessage?: string) {
    setBusyId(device.id);
    try {
      const res = await fetch(`${BASE_PATH}/api/device/command`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deviceId: device.id, command, lockMessage }),
      });
      if (!res.ok) {
        setNotice({ tone: "error", text: `Buyruq yuborilmadi: ${await errorText(res)}` });
        return;
      }
      if (!device.lastSeen && (command === "LOCK" || command === "GET_LOCATION")) {
        setNotice({ tone: "error", text: `${device.customerName} telefoni panelga ulanmagan. Buyruq saqlandi, lekin telefon ulanmaguncha bajarilmaydi.` });
        await loadData();
        return;
      }
      setNotice({
        tone: "ok",
        text:
          command === "LOCK"
            ? `${device.customerName} qurilmasiga bloklash buyrug'i yuborildi.`
            : command === "UNLOCK"
            ? `${device.customerName} qurilmasiga blokdan chiqarish buyrug'i yuborildi.`
            : command === "SEND_REMINDER"
            ? `${device.customerName} uchun to'lov eslatmasi yuborildi.`
            : `${device.customerName} qurilmasidan joylashuv so'raldi.`,
      });
      await loadData();
    } catch {
      setNotice({ tone: "error", text: "Server bilan aloqa yo'q. Buyruq yuborilmadi." });
    } finally {
      setBusyId(null);
    }
  }

  async function generateQr(deviceId: string, isAfterSale = false) {
    setBusyId(deviceId);
    try {
      const res = await fetch(`${BASE_PATH}/api/provisioning/qr?deviceId=${encodeURIComponent(deviceId)}`);
      // 503 = no agent to install yet: the sale itself is saved, so its success message must stay.
      if (isAfterSale && res.status === 503) return;
      const d = (await res.json().catch(() => ({}))) as Partial<QrData> & { error?: string };
      if (!res.ok || !d.qrBase64 || !d.enrollmentCode || !d.json) {
        setNotice({ tone: "error", text: `QR yaratib bo'lmadi: ${d.error ?? `HTTP ${res.status}`}` });
        return;
      }
      setQrData({ qrBase64: d.qrBase64, enrollmentCode: d.enrollmentCode, json: d.json });
    } catch {
      setNotice({ tone: "error", text: "Server bilan aloqa yo'q. QR yaratilmadi." });
    } finally {
      setBusyId(null);
    }
  }

  async function handleEnroll(e: React.FormEvent) {
    e.preventDefault();
    setEnrollError("");
    setIsEnrolling(true);
    try {
      const res = await fetch(`${BASE_PATH}/api/dashboard`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...enrollForm, totalDebt: Number(enrollForm.totalDebt), downPayment: Number(enrollForm.downPayment), months: Number(enrollForm.months) }),
      });
      const d = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; device?: { id: string; platform: string }; isBooked?: boolean };
      if (!d.ok || !d.device) {
        setEnrollError(d.error ?? `Qo'shib bo'lmadi (HTTP ${res.status})`);
        return;
      }
      setNotice(
        d.isBooked === false
          ? { tone: "error", text: "Nasiya saqlandi, lekin ombor yoki kassaga yozilmadi. Savdo bo'limida tekshiring." }
          : { tone: "ok", text: "Qurilma qo'shildi va IMEI reestrida \"nasiyada\" deb belgilandi." }
      );
      setShowEnrollForm(false);
      setEnrollForm(EMPTY_ENROLL);
      await loadData();
      if (d.device.platform === "ANDROID") await generateQr(d.device.id, true);
    } catch {
      setEnrollError("Server bilan aloqa yo'q. Qayta urinib ko'ring.");
    } finally {
      setIsEnrolling(false);
    }
  }

  function openLockDialog(device: Device) {
    setLockText(device.lockMessage || DEFAULT_LOCK_MESSAGE);
    setLockTarget(device);
  }

  async function openDetail(device: Device) {
    const request = ++detailRequest.current; // a slower answer for a previously opened device is dropped
    setDetailDevice(device);
    setDetailPayments([]);
    setDetailCommands([]);
    setIsLoadingDetail(true);
    try {
      const [paymentsRes, commandsRes] = await Promise.all([
        fetch(`${BASE_PATH}/api/device/${encodeURIComponent(device.id)}/payments`),
        fetch(`${BASE_PATH}/api/dashboard`),
      ]);
      if (request !== detailRequest.current) return;
      if (paymentsRes.ok) {
        const pd = (await paymentsRes.json()) as { schedules: PaymentSchedule[] };
        if (request === detailRequest.current) setDetailPayments(pd.schedules);
      } else {
        setNotice({ tone: "error", text: `To'lov jadvali yuklanmadi: ${await errorText(paymentsRes)}` });
      }
      if (commandsRes.ok) {
        const cd = (await commandsRes.json()) as DashboardData;
        if (request === detailRequest.current) setDetailCommands(cd.commands.filter((c) => c.deviceId === device.id));
      }
    } catch {
      if (request === detailRequest.current) setNotice({ tone: "error", text: "Tarmoq xatosi: qurilma tafsilotlari yuklanmadi." });
    } finally {
      if (request === detailRequest.current) setIsLoadingDetail(false);
    }
  }

  async function deleteDevice(device: Device) {
    if (!confirm(`${device.customerName} qurilmasini o'chirishni tasdiqlaysizmi?\nBu amalni ortga qaytarib bo'lmaydi.`)) return;
    setBusyId(device.id);
    try {
      const res = await fetch(`${BASE_PATH}/api/device/${encodeURIComponent(device.id)}`, { method: "DELETE" });
      if (!res.ok) {
        setNotice({ tone: "error", text: `O'chirib bo'lmadi: ${await errorText(res)}` });
        return;
      }
      setNotice({ tone: "ok", text: `${device.customerName} qurilmasi o'chirildi.` });
      setDetailDevice(null);
      await loadData();
    } catch {
      setNotice({ tone: "error", text: "Server bilan aloqa yo'q." });
    } finally {
      setBusyId(null);
    }
  }

  function confirmLock(e: React.FormEvent) {
    e.preventDefault();
    if (!lockTarget) return;
    const target = lockTarget;
    setLockTarget(null);
    void sendCommand(target, "LOCK", lockText.trim() || DEFAULT_LOCK_MESSAGE);
  }

  if (loading) return <FullScreenLoader />;

  if (!session) return <StoreAuthCard onLoggedIn={setSession} />;

  if (!session.storeId) {
    return (
      <WrongRole
        email={session.email}
        need="do'kon administratori"
        otherHref="/super-admin"
        otherLabel="Super Admin panelga o'tish"
        onLogout={() => void handleLogout()}
      />
    );
  }

  // Until the dashboard loads, assume verified so the button does not flicker for normal stores.
  const role = data?.role ?? session.role;
  const [canSell, canCollect, isOwner] = [can(role, "SELL"), can(role, "COLLECT"), can(role, "OWNER")];
  const isPendingApproval = data?.store ? !data.store.isVerified : false;
  // Each new device uses one license credit; the super admin tops them up.
  const isOutOfCredits = !isPendingApproval && data?.store ? data.store.licenseCredits <= 0 : false;
  const plan = buildPlan(Number(enrollForm.totalDebt), Number(enrollForm.months), enrollForm.firstDue);
  const devices = data?.devices ?? [];
  const schedules = data?.schedules ?? [];
  const commands = data?.commands ?? [];
  const overdueCount = devices.filter(
    (d) => d.status === "ACTIVE" && schedules.some((s) => s.deviceId === d.id && effectivePaymentStatus(s) === "OVERDUE")
  ).length;
  const qrDevice = qrData ? devices.find((d) => d.enrollmentCode === qrData.enrollmentCode) : undefined;
  const countBy = (s: DeviceStatus) => devices.filter((d) => d.status === s).length;
  const stats = [
    { label: "Litsenziya", value: data?.store ? data.store.licenseCredits : undefined },
    { label: "Jami", value: data ? devices.length : undefined },
    ...(Object.keys(DEVICE_STATUS) as DeviceStatus[]).map((s) => ({
      label: DEVICE_STATUS[s].label,
      value: data ? countBy(s) : undefined,
      tone: DEVICE_STATUS[s].text,
    })),
  ];
  const nav: PanelNavItem[] = [
    { href: "#devices", label: "Qurilmalar", icon: Smartphone },
    ...(canCollect ? [{ href: "#collections", label: "Undiruv", icon: PhoneCall }] : []),
    { href: "#schedule", label: "To'lov jadvali", icon: Calendar },
    ...(commands.length > 0 ? [{ href: "#commands", label: "So'nggi buyruqlar", icon: ClipboardList }] : []),
    ...(isOwner
      ? [
          { href: "#auto-lock", label: "Avtomatik bloklash", icon: Lock },
          { href: "#notices", label: "Xabarlar", icon: Bell },
          { href: "#payments", label: "Onlayn to'lov", icon: CreditCard },
        ]
      : []),
  ];

  return (
    <PanelShell
      caption="Do'kon paneli"
      title="Do'kon paneli"
      subtitle="Nasiya qurilmalari, to'lovlar va buyruqlar"
      email={session.email}
      nav={nav}
      role={role}
      onLogout={() => void handleLogout()}
      actions={
        <>
          <button type="button" onClick={() => void loadData()} disabled={isRefreshing} className="btn-secondary">
            <RefreshCw aria-hidden className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`} />
            Yangilash
          </button>
          {canSell && <button
            type="button"
            onClick={() => { setEnrollError(""); setShowEnrollForm(true); }}
            disabled={isPendingApproval || isOutOfCredits}
            title={isPendingApproval ? "Do'kon tasdiqlangach ochiladi" : isOutOfCredits ? "Litsenziya krediti tugagan" : undefined}
            className="btn-primary"
          >
            <Plus aria-hidden className="h-4 w-4" />
            Yangi qurilma qo&apos;shish
          </button>}
        </>
      }
    >
      <NoticeBar notice={notice} onClose={() => setNotice(null)} />

      {isPendingApproval && (
        <div role="status" className="flex items-start gap-3 rounded-2xl border border-warn/30 bg-warn-soft px-4 py-3 text-sm text-warn-ink">
          <Clock aria-hidden className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-semibold">{data?.store?.name}: tasdiqlash kutilmoqda</p>
            <p className="mt-1 leading-5">
              Administrator do&apos;koningizni tekshirib tasdiqlaydi. Shundan keyin nasiyaga sotilgan telefonlarni qo&apos;sha
              olasiz. Sahifani &quot;Yangilash&quot; tugmasi bilan tekshirib turing.
            </p>
          </div>
        </div>
      )}

      {isOutOfCredits && (
        <div role="status" className="flex items-start gap-3 rounded-2xl border border-warn/30 bg-warn-soft px-4 py-3 text-sm text-warn-ink">
          <KeyRound aria-hidden className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-semibold">Litsenziya krediti tugagan</p>
            <p className="mt-1 leading-5">
              Har bir yangi qurilma 1 kredit oladi. Kredit olish uchun administrator bilan bog&apos;laning, so&apos;ng
              &quot;Yangilash&quot; tugmasini bosing.
            </p>
          </div>
        </div>
      )}

      <StatTiles label="Qurilmalar holati" stats={stats} />

      {showEnrollForm && (
        <Modal title="Yangi qurilma qo'shish" icon={Plus} onClose={() => setShowEnrollForm(false)}>
          <form onSubmit={handleEnroll} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              {ENROLL_FIELDS.map(({ key, label, placeholder, optional, props }) => (
                <div key={key}>
                  <label htmlFor={`enroll-${key}`} className="field-label">{label}</label>
                  <input
                    id={`enroll-${key}`}
                    className={`input-field ${props?.inputMode === "numeric" ? "font-mono" : ""}`}
                    placeholder={placeholder}
                    value={enrollForm[key]}
                    onChange={(e) => setEnrollForm((p) => ({ ...p, [key]: e.target.value }))}
                    required={!optional}
                    {...props}
                  />
                </div>
              ))}
              <div>
                <label htmlFor="enroll-platform" className="field-label">Platforma</label>
                <select
                  id="enroll-platform"
                  className="input-field"
                  value={enrollForm.platform}
                  onChange={(e) => setEnrollForm((p) => ({ ...p, platform: e.target.value }))}
                >
                  <option value="ANDROID">Android</option>
                  <option value="IOS">iOS</option>
                </select>
              </div>
            </div>
            {plan && (
              <p role="status" className="rounded-2xl bg-surface-2 px-4 py-3 text-sm leading-5 text-ink">
                {plan.length} oy, oyiga <span className="font-mono font-semibold">{formatMoney(plan[0].amount)}</span>. Oxirgi to&apos;lov{" "}
                {new Date(plan[plan.length - 1].dueDate).toLocaleDateString("ru-RU")}:{" "}
                <span className="font-mono font-semibold">{formatMoney(plan[plan.length - 1].amount)}</span>.
              </p>
            )}
            {plan && (plan.length > LEGAL_MAX_MONTHS || Number(enrollForm.totalDebt) > LEGAL_MAX_PRICE) && (
              <p role="status" className="rounded-2xl border border-warn/30 bg-warn-soft px-4 py-3 text-sm leading-5 text-warn-ink">
                2027-yil 1-yanvardan PQ-294 qarori nasiyani {LEGAL_MAX_MONTHS} oy va {formatMoney(LEGAL_MAX_PRICE)} bilan cheklaydi. Do&apos;koningizga
                tegishli yoki yo&apos;qligini yuristdan so&apos;rang.
              </p>
            )}
            {enrollForm.platform === "IOS" && (
              <p className="rounded-2xl border border-warn/30 bg-warn-soft px-4 py-3 text-sm leading-5 text-warn-ink">
                iPhone uchun shartnoma, to&apos;lov jadvali, onlayn to&apos;lov va IMEI bazasidagi belgi ishlaydi. Masofadan bloklash ishlamaydi: Apple nasiyaga sotilgan
                telefonni boshqarishga ruxsat bermaydi. Boshlang&apos;ich to&apos;lovni kattaroq oling va kafil yozing.
              </p>
            )}
            {enrollError && <p role="alert" className="text-sm font-medium text-bad">{enrollError}</p>}
            <div className="flex gap-3 pt-2">
              <button type="submit" disabled={isEnrolling} aria-busy={isEnrolling} className="btn-primary flex-1">
                {isEnrolling && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
                Qo&apos;shish
              </button>
              <button type="button" onClick={() => setShowEnrollForm(false)} className="btn-secondary flex-1">
                Bekor qilish
              </button>
            </div>
          </form>
        </Modal>
      )}

      {lockTarget && (
        <Modal title="Qurilmani bloklash" icon={Lock} onClose={() => setLockTarget(null)} size="max-w-md">
          <form onSubmit={confirmLock} className="space-y-4">
            <p className="text-sm leading-5 text-muted">
              <span className="font-semibold text-ink">{lockTarget.customerName}</span> ({lockTarget.model}) qurilmasi
              bloklanadi. Mijoz ekranda quyidagi xabarni ko&apos;radi:
            </p>
            <div>
              <label htmlFor="lock-message" className="field-label">Ekrandagi xabar</label>
              <textarea
                id="lock-message"
                className="input-field resize-y"
                rows={3}
                maxLength={300}
                value={lockText}
                onChange={(e) => setLockText(e.target.value)}
              />
              <p className="mt-1 text-right font-mono text-xs text-muted">{lockText.length}/300</p>
            </div>
            <div className="flex gap-3">
              <button type="submit" className="btn-danger flex-1">
                <Lock aria-hidden className="h-4 w-4" />
                Bloklash
              </button>
              <button type="button" onClick={() => setLockTarget(null)} className="btn-secondary flex-1">
                Bekor qilish
              </button>
            </div>
          </form>
        </Modal>
      )}

      {qrData && (
        <Modal title="Telefonni ulash" icon={QrCode} onClose={() => setQrData(null)} size="max-w-md">
          <div className="space-y-4 text-center">
            {/* eslint-disable-next-line @next/next/no-img-element -- data: URL from the API */}
            <img src={qrData.qrBase64} alt="Qurilmani ro'yxatdan o'tkazish uchun QR kod" className="mx-auto rounded-2xl border border-line bg-white p-2" width={280} height={280} />
            <div className="space-y-2 text-sm text-muted">
              <p role="status" className={`rounded-2xl px-4 py-3 font-semibold ${qrDevice?.lastSeen ? "bg-ok-soft text-ok-ink" : "bg-warn-soft text-warn-ink"}`}>
                {qrDevice?.lastSeen ? "Telefon ulandi. Mijozga berishingiz mumkin." : "Telefon ulanishi kutilmoqda..."}
              </p>
              <p>Ulash kodi: <span className="font-mono font-semibold text-accent-ink">{qrData.enrollmentCode}</span></p>
              <ol className="list-decimal space-y-1 pl-5 text-left leading-5">
                <li>Telefon yangi yoki zavod holatiga qaytarilgan bo&apos;lsin (Android 9 yoki yangi).</li>
                <li>Birinchi &quot;Salom&quot; ekranida bo&apos;sh joyga <strong className="text-ink">6 marta</strong> ketma-ket bosing: QR skaner ochiladi.</li>
                <li>Shu QR kodni skanerlang va Wi-Fi&apos;ga ulaning. Ilova o&apos;zi o&apos;rnatiladi.</li>
                <li>Mijoz shartlarni o&apos;qib, telefonda tasdiqlasin.</li>
              </ol>
            </div>
            <details className="text-left text-xs text-muted">
              <summary className="flex min-h-11 cursor-pointer items-center hover:text-ink">JSON payloadni ko&apos;rish</summary>
              <pre className="mt-2 overflow-x-auto rounded-xl bg-surface-2 p-3 font-mono text-xs text-ink">{JSON.stringify(qrData.json, null, 2)}</pre>
            </details>
          </div>
        </Modal>
      )}

      <PanelSection id="devices" title={`Qurilmalar (${devices.length})`} icon={Smartphone}>
        {!data ? (
          <SectionMessage isLoading>Yuklanmoqda...</SectionMessage>
        ) : devices.length === 0 ? (
          <SectionMessage>Hali qurilma qo&apos;shilmagan. &quot;Yangi qurilma qo&apos;shish&quot; tugmasini bosing.</SectionMessage>
        ) : (
          <DevicesTable
            devices={devices}
            schedules={schedules}
            busyId={busyId}
            canSell={canSell}
            canCommand={canCollect}
            onDetail={(d) => void openDetail(d)}
            onQr={(id) => void generateQr(id)}
            onCommand={(d, command) => void sendCommand(d, command)}
            onLock={openLockDialog}
          />
        )}
      </PanelSection>

      {detailDevice && (
        <DeviceDetailModal
          device={detailDevice}
          payments={detailPayments}
          commands={detailCommands}
          isLoading={isLoadingDetail}
          busyId={busyId}
          canSell={canSell}
          canDelete={isOwner}
          onMarkPaid={(p) => void markPaid(detailDevice, p)}
          onDelete={() => void deleteDevice(detailDevice)}
          onClose={() => setDetailDevice(null)}
        />
      )}

      {canCollect && (
        <PanelSection id="collections" title="Undiruv" icon={PhoneCall}>
          <CollectionsPanel version={data} />
        </PanelSection>
      )}

      <PanelSection id="schedule" title="To'lov jadvali" icon={Calendar}>
        {!data ? (
          <SectionMessage isLoading>Yuklanmoqda...</SectionMessage>
        ) : schedules.length === 0 ? (
          <SectionMessage>To&apos;lov jadvali mavjud emas.</SectionMessage>
        ) : (
          <ScheduleTable schedules={schedules} devices={devices} busyId={busyId} onMarkPaid={(d, s) => void markPaid(d, s)} />
        )}
      </PanelSection>

      {commands.length > 0 && (
        <PanelSection id="commands" title="So'nggi buyruqlar" icon={ClipboardList}>
          <RecentCommands commands={commands} devices={devices} />
        </PanelSection>
      )}

      {isOwner && <>
      <PanelSection id="auto-lock" title="Avtomatik bloklash" icon={Lock}>
        <div className="p-5">{data?.store && (
          <AutoLockSettings days={data.store.autoLockDays ?? null} overdueCount={overdueCount} onSaved={loadData} />
        )}</div>
      </PanelSection>

      <PanelSection id="notices" title="Avtomatik xabarlar" icon={Bell}>
        <div className="p-5">{data?.store && <NoticeSettings enabled={data.store.autoNotices !== false} onSaved={loadData} />}</div>
      </PanelSection>

      <PanelSection id="logo" title="Do'kon logosi" icon={ImageIcon}>
        <div className="p-5">{data?.store && <LogoSettings storeName={data.store.name} />}</div>
      </PanelSection>

      <PanelSection id="payments" title="Onlayn to'lov (Payme / Click)" icon={CreditCard}>
        <div className="p-5"><GatewaySettings /></div>
      </PanelSection>
      </>}
    </PanelShell>
  );
}
