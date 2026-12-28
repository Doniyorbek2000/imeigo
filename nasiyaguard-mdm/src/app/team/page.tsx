"use client";

import { useCallback, useEffect, useState } from "react";
import { Banknote, Clock, LogIn, LogOut, MapPin, Percent, Trash2, Users, Wallet } from "lucide-react";
import { errorText, FullScreenLoader, logout, NoticeBar, type Notice } from "@/components/ui";
import { PanelSection, PanelShell, SectionMessage } from "@/components/PanelShell";
import { StoreAuthCard } from "@/components/StoreAuthCard";
import { formatMoney } from "@/components/dashboard/model";
import { FormDialog } from "@/components/shop/FormDialog";
import { BASE_PATH } from "@/lib/base-path";
import { tashkentDay } from "@/lib/payment-due";
import type { currentDay, PayRow, workSettings } from "@/lib/team";

interface Data {
  rows: PayRow[];
  settings: Awaited<ReturnType<typeof workSettings>>;
  today: Awaited<ReturnType<typeof currentDay>>;
  isOwner: boolean;
  role: string;
  email: string;
}
type Dialog = { kind: "rules" } | { kind: "terms" | "entry"; row: PayRow } | null;

const OFFLINE = "Server bilan aloqa yo'q. Qayta urinib ko'ring.";
const ENTRIES: Record<string, string> = { BONUS: "Bonus", FINE: "Jarima", PAYOUT: "Berildi" };
const ROLES: Record<string, string> = { STORE_SELLER: "Sotuvchi", STORE_COLLECTOR: "Undiruvchi" };
const BTN = "btn-secondary px-3 text-xs";
const time = (iso: string) => new Date(iso).toLocaleTimeString("ru-RU", { timeZone: "Asia/Tashkent", hour: "2-digit", minute: "2-digit" });
const day = (d: string) => d.split("-").reverse().join(".");

function locate(): Promise<{ latitude: number; longitude: number; accuracy: number } | null> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      ({ coords: { latitude, longitude, accuracy } }) => resolve({ latitude, longitude, accuracy }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 }
    );
  });
}

function PayCard({ row, isOwner, onDialog, onRemove }: {
  row: PayRow;
  isOwner: boolean;
  onDialog: (kind: "terms" | "entry") => void;
  onRemove: (id: string) => void;
}) {
  const isSeller = row.role === "STORE_SELLER";
  const lines: [string, number][] = [
    ["Oylik va kunlik", row.base],
    [`${isSeller ? "Savdosidan" : "Olgan to'lovlaridan"} ${row.terms.bonusBps / 100}% (${formatMoney(isSeller ? row.sold : row.collected)})`, row.share],
    ["Bonuslar", row.bonus], ["Jarimalar", -row.fines], ["Berilgan", -row.paid],
  ];
  return (
    <li className="space-y-3 p-5 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-base font-semibold text-ink">{row.name}{row.isDisabled && " (ishdan ketgan)"}</p>
          <p className="text-xs text-muted">{ROLES[row.role]}. Ish kunlari: {row.daysWorked}, soat: {row.hours}, kechikkan: {row.lateDays}</p>
        </div>
        <p className="text-right"><span className="block text-xs text-muted">Berilishi kerak</span><span className="font-mono text-lg font-bold text-ink">{row.left < 0 && "−"}{formatMoney(Math.abs(row.left))}</span></p>
      </div>
      <dl className="grid gap-x-6 sm:grid-cols-2">
        {lines.filter(([, sum]) => sum !== 0).map(([label, sum]) => (
          <div key={label} className="flex justify-between gap-3 border-b border-line py-1.5">
            <dt className="text-muted">{label}</dt>
            <dd className="whitespace-nowrap font-mono text-ink">{sum < 0 && "−"}{formatMoney(Math.abs(sum))}</dd>
          </div>
        ))}
      </dl>
      {isOwner && (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => onDialog("entry")} className={BTN}><Wallet aria-hidden className="h-4 w-4" />Oylik berish, bonus, jarima</button>
          <button type="button" onClick={() => onDialog("terms")} className={BTN}><Percent aria-hidden className="h-4 w-4" />Ish haqi shartlari</button>
        </div>
      )}
      {row.entries.length > 0 && (
        <ul className="divide-y divide-line rounded-2xl border border-line">
          {row.entries.map((e) => (
            <li key={e.id} className="flex items-center justify-between gap-3 px-3 py-1.5">
              <span className="min-w-0 break-words">{ENTRIES[e.kind]}: <span className="font-mono">{formatMoney(e.amount)}</span>{e.note && <span className="block text-xs text-muted">{e.note}</span>}</span>
              {isOwner && <button type="button" onClick={() => onRemove(e.id)} className="icon-btn" aria-label={`${ENTRIES[e.kind]} ${formatMoney(e.amount)}: o'chirish`}><Trash2 aria-hidden className="h-4 w-4 text-bad" /></button>}
            </li>
          ))}
        </ul>
      )}
      {row.days.length > 0 && (
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-ink">Davomat</summary>
          <ul className="divide-y divide-line">
            {row.days.map((d) => (
              <li key={d.day} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                <span>{day(d.day)}: {time(d.startedAt)} – {d.endedAt ? time(d.endedAt) : "tugatilmagan"}</span>
                <span className={d.lateMinutes > 0 ? "badge-locked" : "badge-active"}>{d.lateMinutes > 0 ? `${d.lateMinutes} daqiqa kech${d.fine > 0 ? `, ${formatMoney(d.fine)}` : ""}` : "O'z vaqtida"}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </li>
  );
}

export default function TeamPage() {
  const [data, setData] = useState<Data | null>(null);
  const [status, setStatus] = useState<"loading" | "signed-out" | "ready">("loading");
  const [month, setMonth] = useState(() => tashkentDay(Date.now()).slice(0, 7));
  const [notice, setNotice] = useState<Notice>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [isBusy, setIsBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`${BASE_PATH}/api/team?month=${month}`);
      if (res.status === 401) return setStatus("signed-out");
      if (res.ok) setData((await res.json()) as Data);
      else setNotice({ tone: "error", text: await errorText(res) });
    } catch {
      setNotice({ tone: "error", text: OFFLINE });
    }
    setStatus("ready");
  }, [month]);
  useEffect(() => void load(), [load]);

  async function send(body: object, done: string): Promise<string | null> {
    try {
      const res = await fetch(`${BASE_PATH}/api/team`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!res.ok) return await errorText(res);
      setDialog(null);
      setNotice({ tone: "ok", text: done });
      await load();
      return null;
    } catch {
      return OFFLINE;
    }
  }

  async function press(body: () => Promise<object> | object, done: string) {
    setIsBusy(true);
    const failed = await send(await body(), done);
    setIsBusy(false);
    if (failed) setNotice({ tone: "error", text: failed });
  }

  if (status === "loading") return <FullScreenLoader />;
  if (status === "signed-out") return <StoreAuthCard onLoggedIn={() => void load()} />;
  const { settings, today } = data ?? {};

  return (
    <PanelShell
      caption="Jamoa" title="Jamoa" subtitle={settings?.storeName ?? ""} email={data?.email ?? ""} role={data?.role} nav={[]}
      onLogout={() => void logout().then(() => setStatus("signed-out"))}
      actions={<input type="month" aria-label="Oy" className="input-field w-auto" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />}
    >
      <NoticeBar notice={notice} onClose={() => setNotice(null)} />

      {data && !data.isOwner && (
        <PanelSection id="clock" title="Bugungi ish kuni" icon={Clock}>
          <div className="space-y-4 p-5 text-sm">
            <p className="text-ink">
              {!today ? "Ish boshlangani hali yozilmagan." : `Boshlandi: ${time(today.startedAt)}${today.lateMinutes > 0 ? ` (${today.lateMinutes} daqiqa kech)` : ""}${today.endedAt ? `. Tugadi: ${time(today.endedAt)}` : ""}`}
            </p>
            {!today?.endedAt && (
              <button
                type="button" disabled={isBusy} aria-busy={isBusy} className={today ? "btn-danger" : "btn-primary"}
                onClick={() => void press(async () => ({ action: today ? "end" : "start", at: await locate() }), today ? "Ish tugagani yozildi." : "Ish boshlangani yozildi.")}
              >
                {today ? <LogOut aria-hidden className="h-4 w-4" /> : <LogIn aria-hidden className="h-4 w-4" />}
                {isBusy ? "Tekshirilmoqda..." : today ? "Ishni tugatish" : "Ishni boshlash"}
              </button>
            )}
            <p className="text-xs leading-5 text-muted">Do&apos;konda ekaningizni tekshirish uchun joylashuvingiz bir marta so&apos;raladi. U saqlanmaydi.</p>
          </div>
        </PanelSection>
      )}

      {data?.isOwner && settings && (
        <PanelSection id="rules" title="Davomat qoidalari" icon={Clock} action={<button type="button" onClick={() => setDialog({ kind: "rules" })} className="btn-secondary">O&apos;zgartirish</button>}>
          <div className="space-y-4 p-5 text-sm">
            <p className="text-ink">
              {settings.workStart ? `Ish ${settings.workStart} da boshlanadi. Kechikkan kun uchun jarima: ${settings.lateFine > 0 ? formatMoney(settings.lateFine) : "yo'q"}.` : "Ish boshlanish vaqti belgilanmagan, kechikish hisoblanmaydi."}
            </p>
            <ul className="divide-y divide-line rounded-2xl border border-line">
              {settings.places.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                  <span className="flex flex-wrap items-center gap-2 font-semibold text-ink">{p.name}<span className={p.hasPoint ? "badge-active" : "badge-warning"}>{p.hasPoint ? "Joylashuv saqlangan" : "Joylashuv yo'q"}</span></span>
                  <button type="button" disabled={isBusy} className={BTN}
                    onClick={() => void press(async () => {
                      const at = p.hasPoint ? null : await locate();
                      return { action: "place", branchId: p.id, at, isCleared: p.hasPoint };
                    }, p.hasPoint ? "Joylashuv o'chirildi." : "Joylashuv saqlandi.")}>
                    <MapPin aria-hidden className="h-4 w-4" />{p.hasPoint ? "O'chirish" : "Hozirgi joyimni saqlash"}
                  </button>
                </li>
              ))}
            </ul>
            <p className="text-xs leading-5 text-muted">Joylashuvni do&apos;konda turib saqlang. Shundan keyin xodim faqat do&apos;kondan 150 metr atrofida ishni boshlay oladi. Joylashuv saqlanmasa, tekshirilmaydi.</p>
          </div>
        </PanelSection>
      )}

      <PanelSection id="pay" title={data?.isOwner ? "Oylik" : "Mening oyligim"} icon={data?.isOwner ? Users : Banknote}>
        {!data ? null : data.rows.length === 0 ? (
          <SectionMessage>Hali xodim yo&apos;q. Uni &quot;Savdo&quot; sahifasida qo&apos;shing.</SectionMessage>
        ) : (
          <ul className="divide-y divide-line">
            {data.rows.map((row) => (
              <PayCard key={row.userId} row={row} isOwner={data.isOwner} onDialog={(kind) => setDialog({ kind, row })}
                onRemove={(id) => confirm("Yozuv o'chirilsinmi?") && void press(() => ({ action: "remove-entry", id }), "Yozuv o'chirildi.")} />
            ))}
          </ul>
        )}
      </PanelSection>

      {dialog?.kind === "rules" && settings && (
        <FormDialog title="Davomat qoidalari" icon={Clock} submit="Saqlash" onClose={() => setDialog(null)}
          fields={[
            { key: "workStart", label: "Ish nechada boshlanadi", kind: "time", initial: settings.workStart ?? "", optional: true },
            { key: "lateFine", label: "Kechikkan kun uchun jarima (so'm)", kind: "money", initial: String(settings.lateFine) },
          ]}
          onSubmit={(v) => send({ action: "rules", ...v }, "Qoidalar saqlandi.")} />
      )}
      {dialog?.kind === "terms" && (
        <FormDialog title={dialog.row.name} icon={Percent} submit="Saqlash" onClose={() => setDialog(null)}
          fields={[
            { key: "monthPay", label: "Oylik (so'm)", kind: "money", initial: String(dialog.row.terms.monthPay) },
            { key: "dayPay", label: "Har ish kuni uchun (so'm)", kind: "money", initial: String(dialog.row.terms.dayPay) },
            { key: "percent", label: dialog.row.role === "STORE_SELLER" ? "O'z savdosidan foiz" : "O'zi olgan to'lovlardan foiz", kind: "count", step: 0.01, max: 100, initial: String(dialog.row.terms.bonusBps / 100) },
          ]}
          hint={() => <p className="text-xs leading-5 text-muted">Kerakmasini 0 qoldiring. O&apos;zgarish o&apos;tgan oylar hisobiga ham ta&apos;sir qiladi.</p>}
          onSubmit={({ percent, ...v }) => send({ action: "terms", userId: dialog.row.userId, ...v, bonusBps: Math.round(Number(percent) * 100) }, "Shartlar saqlandi.")} />
      )}
      {dialog?.kind === "entry" && (
        <FormDialog title={dialog.row.name} icon={Wallet} submit="Saqlash" onClose={() => setDialog(null)}
          fields={[
            { key: "kind", label: "Nima", options: [["PAYOUT", "Oylik yoki avans berildi"], ["BONUS", "Bonus"], ["FINE", "Jarima"]] },
            { key: "amount", label: "Summa (so'm)", kind: "money", min: 1 },
            { key: "source", label: "Qayerdan berildi", options: [["OTHER", "Kassadan tashqari"], ["TILL", "Asosiy do'kon kassasidan"]], isHidden: (v) => v.kind !== "PAYOUT" },
            { key: "note", label: "Izoh", optional: true },
          ]}
          hint={(v) => (v.kind === "PAYOUT" ? <p className="text-xs leading-5 text-muted">Bu summa &quot;Moliya&quot; sahifasida ish haqi xarajati bo&apos;lib o&apos;zi yoziladi.</p> : null)}
          onSubmit={(v) => send({ action: "entry", userId: dialog.row.userId, month, ...v }, "Yozildi.")} />
      )}
    </PanelShell>
  );
}
