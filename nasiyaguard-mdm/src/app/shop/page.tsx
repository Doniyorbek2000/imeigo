"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Banknote, Boxes, Pencil, Plus, Receipt, RefreshCw, Search, ShoppingCart, Smartphone, Store, Trash2, Truck, Undo2, Users } from "lucide-react";
import { errorText, FullScreenLoader, logout, NoticeBar, type Notice } from "@/components/ui";
import { PanelSection, PanelShell, SectionMessage, StatTiles, TBODY, TD, TH, THEAD_ROW } from "@/components/PanelShell";
import { StoreAuthCard } from "@/components/StoreAuthCard";
import { formatMoney } from "@/components/dashboard/model";
import { FormDialog } from "@/components/shop/FormDialog";
import { ImeiScanner } from "@/components/shop/ImeiScanner";
import { PhonesDialog } from "@/components/shop/PhonesDialog";
import { OFFLINE, postShop, type ShopResult } from "@/components/shop/post";
import { SendCode } from "@/components/shop/SendCode";
import { StaffPanel } from "@/components/shop/StaffPanel";
import { BASE_PATH } from "@/lib/base-path";
import { EXPENSE_CATEGORIES } from "@/lib/expense-categories";
import type { ShopState } from "@/lib/shop";

type State = ShopState & { branchId: string | null; isOwner: boolean; role: string; email: string; storeName: string; fee: number; balance: number | null; hasImego: boolean };
type Item = State["stock"][number];
type Sale = State["sales"][number];
type Dialog = { kind: "open" | "close" | "in" | "out" | "stock" | "phones" | "branch" } | { kind: "return"; sale: Sale } | { kind: "sell" | "price" | "move"; item: Item } | null;

const METHODS: [string, string][] = [["CASH", "Naqd"], ["CARD", "Karta"], ["TRANSFER", "O'tkazma"]];
const METHOD: Record<string, string> = Object.fromEntries(METHODS);
const OUT_KINDS: [string, string][] = [...Object.entries(EXPENSE_CATEGORIES), ["", "Xarajat emas (egasiga, bankka, ta'minotchiga)"]];
const MOVES: Record<string, string> = {
  SALE: "Sotuv", RETURN: "Qaytarish", DOWN_PAYMENT: "Boshlang'ich to'lov", INSTALLMENT: "Nasiya to'lovi", IN: "Kirim", OUT: "Chiqim",
};
const BTN = "btn-secondary px-3 text-xs";
const when = (iso: string) => new Date(iso).toLocaleString("ru-RU", { timeZone: "Asia/Tashkent", dateStyle: "short", timeStyle: "short" });

/** The App Store build shows no way to top up (Apple rule 3.1.1); same check as the IMEGO web app. */
const canTopUp = () => !/IMEIUZApp/.test(navigator.userAgent) || /Android|IMEGOIAP/.test(navigator.userAgent);

/** Picked up by the sale form on /dashboard (the IMEI key is shared with the IMEGO web app). */
function startInstallment(item: Item) {
  sessionStorage.setItem("imego-sale-imei", item.imei ?? "");
  sessionStorage.setItem("imego-sale-model", item.model);
  window.location.href = `${BASE_PATH}/dashboard`;
}

export default function ShopPage() {
  const [state, setState] = useState<State | null>(null);
  const [status, setStatus] = useState<"loading" | "signed-out" | "ready">("loading");
  const [branchId, setBranchId] = useState("");
  const [notice, setNotice] = useState<Notice>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [query, setQuery] = useState("");
  const [isBusy, setIsBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`${BASE_PATH}/api/shop?branchId=${encodeURIComponent(branchId)}`);
      if (res.status === 401) return setStatus("signed-out");
      if (res.ok) setState((await res.json()) as State);
      else setNotice({ tone: "error", text: await errorText(res) });
    } catch {
      setNotice({ tone: "error", text: OFFLINE });
    }
    setStatus("ready");
  }, [branchId]);
  useEffect(() => void load(), [load]);

  async function run(body: Record<string, unknown>): Promise<ShopResult> {
    const result = await postShop({ branchId, ...body });
    if (!result.error) await load();
    return result;
  }

  /** For the dialogs: an error stays in the dialog, success closes it. */
  async function submit(body: Record<string, unknown>, done: string | ((result: Record<string, unknown>) => string)): Promise<string | null> {
    const result = await run(body);
    if (result.error) return result.error;
    setDialog(null);
    setNotice({ tone: "ok", text: typeof done === "string" ? done : done(result) });
    return null;
  }

  async function click(body: Record<string, unknown>, question: string, done: string) {
    if (!confirm(question)) return;
    setIsBusy(true);
    const failed = await submit(body, done);
    setIsBusy(false);
    if (failed) setNotice({ tone: "error", text: failed });
  }

  if (status === "loading") return <FullScreenLoader />;
  if (status === "signed-out") return <StoreAuthCard onLoggedIn={() => void load()} />;

  const branches: [string, string][] = [["", "Asosiy do'kon"], ...(state?.branches ?? []).map((b): [string, string] => [b.id, b.name])];
  const shift = state?.shift;
  const isOwner = state?.isOwner ?? false;
  const fee = state?.fee ?? 0;
  const paidNote = fee > 0 ? ` Do'kon hamyonidan ${formatMoney(fee)} yechiladi.` : "";
  const needle = query.trim().toLowerCase();
  const stock = (state?.stock ?? []).filter((i) => !needle || [i.model, i.imei, i.imei2, i.supplier].some((v) => v?.toLowerCase().includes(needle)));

  /** A scanned phone opens its sale; one that is not here stays in the search box. */
  function findScanned(imeis: string[]) {
    const item = state?.stock.find((i) => imeis.some((imei) => imei === i.imei || imei === i.imei2));
    if (item) return setDialog({ kind: "sell", item });
    setQuery(imeis[0]);
    setNotice({ tone: "error", text: `${imeis[0]} bu filial omborida yo'q.` });
  }

  return (
    <PanelShell
      caption="Savdo" title="Savdo" subtitle={state ? `${state.storeName}, ${branches.find(([id]) => id === (state.branchId ?? ""))?.[1]}` : ""}
      email={state?.email ?? ""} role={state?.role}
      nav={[
        { href: "#till", label: "Kassa", icon: Banknote },
        { href: "#stock", label: "Ombor", icon: Boxes },
        { href: "#sales", label: "Sotuvlar", icon: Receipt },
        ...(isOwner ? [{ href: "#staff", label: "Xodimlar", icon: Users }] : []),
      ]}
      onLogout={() => void logout().then(() => setStatus("signed-out"))}
      actions={
        <>
          {isOwner && (
            <select aria-label="Filial" className="input-field w-auto" value={branchId} onChange={(e) => setBranchId(e.target.value)}>
              {branches.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          )}
          {isOwner && <button type="button" onClick={() => setDialog({ kind: "branch" })} className="btn-secondary"><Store aria-hidden className="h-4 w-4" />Filial qo&apos;shish</button>}
          <button type="button" onClick={() => void load()} className="btn-secondary"><RefreshCw aria-hidden className="h-4 w-4" />Yangilash</button>
        </>
      }
    >
      <NoticeBar notice={notice} onClose={() => setNotice(null)} />
      {!state ? null : (
        <>
          <StatTiles
            label="Bugun"
            stats={[
              { label: "Bugun sotildi", value: state.today.count },
              { label: "Omborda, dona", value: state.stock.reduce((sum, i) => sum + i.qty, 0) },
            ]}
          />

          <PanelSection id="till" title="Kassa" icon={Banknote}>
            {!shift ? (
              <div className="flex flex-wrap items-center justify-between gap-3 p-5 text-sm text-muted">
                <p>Smena yopiq. Sotuvni boshlash uchun smenani oching.</p>
                <button type="button" onClick={() => setDialog({ kind: "open" })} className="btn-primary">Smenani ochish</button>
              </div>
            ) : (
              <>
                <div className="space-y-4 p-5">
                  <p className="text-sm text-muted">Ochdi: {shift.openedBy}, {when(shift.openedAt)}. Boshida: {formatMoney(shift.openingCash)}</p>
                  <dl className="grid gap-3 sm:grid-cols-3">
                    {([["Kassada naqd", shift.cash], ["Karta", shift.card], ["O'tkazma", shift.transfer]] as const).map(([label, sum]) => (
                      <div key={label} className="rounded-2xl bg-surface-2 p-4">
                        <dt className="text-xs font-semibold text-muted">{label}</dt>
                        <dd className="font-mono text-lg font-bold text-ink">{formatMoney(sum)}</dd>
                      </div>
                    ))}
                  </dl>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => setDialog({ kind: "in" })} className="btn-secondary">Kirim</button>
                    <button type="button" onClick={() => setDialog({ kind: "out" })} className="btn-secondary">Chiqim</button>
                    <button type="button" onClick={() => setDialog({ kind: "close" })} className="btn-danger">Smenani yopish</button>
                  </div>
                </div>
                {shift.moves.length > 0 && (
                  <ul className="max-h-80 divide-y divide-line overflow-y-auto border-t border-line text-sm">
                    {shift.moves.map((m) => (
                      <li key={m.id} className="flex items-start justify-between gap-3 px-5 py-2.5">
                        <span className="min-w-0 break-words">
                          <span className="font-semibold text-ink">{MOVES[m.kind]}</span>: {m.note}
                          <span className="block text-xs text-muted">{when(m.createdAt)}, {m.author}, {METHOD[m.method]}</span>
                        </span>
                        <span className={`shrink-0 whitespace-nowrap font-mono font-semibold ${m.amount < 0 ? "text-bad" : "text-ok"}`}>
                          {m.amount > 0 ? "+" : "−"}{formatMoney(Math.abs(m.amount))}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
            {state.closedShifts.length > 0 && (
              <details className="border-t border-line px-5 text-sm">
                <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-ink">Yopilgan smenalar</summary>
                <ul className="divide-y divide-line pb-3">
                  {state.closedShifts.map((s) => {
                    const diff = s.counted - s.expected;
                    return (
                      <li key={s.id} className="flex flex-wrap justify-between gap-2 py-2">
                        <span className="text-muted">{when(s.openedAt)} – {when(s.closedAt)}, {s.closedBy}</span>
                        <span>
                          <span className="font-mono">{formatMoney(s.counted)}</span>{" "}
                          <span className={diff === 0 ? "badge-active" : "badge-locked"}>{diff === 0 ? "To'g'ri" : diff < 0 ? `Kam: ${formatMoney(-diff)}` : `Ortiq: ${formatMoney(diff)}`}</span>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </details>
            )}
          </PanelSection>

          <PanelSection
            id="stock" title="Ombor" icon={Boxes}
            action={isOwner && (
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setDialog({ kind: "phones" })} className="btn-primary"><Smartphone aria-hidden className="h-4 w-4" />Telefon kiritish</button>
                <button type="button" onClick={() => setDialog({ kind: "stock" })} className="btn-secondary"><Plus aria-hidden className="h-4 w-4" />Aksessuar</button>
              </div>
            )}
          >
            {fee > 0 && (
              <p className="border-b border-line px-5 py-3 text-sm leading-6 text-muted">
                Telefon kiritish bepul. Ombordan chiqqan har bir telefon uchun (sotuv, nasiya, o&apos;chirish) do&apos;kon hamyonidan <span className="whitespace-nowrap font-semibold text-ink">{formatMoney(fee)}</span> yechiladi.
                {state.balance !== null && canTopUp() && (
                  <> Hamyonda: <span className={`whitespace-nowrap font-semibold ${state.balance < fee ? "text-bad" : "text-ink"}`}>{formatMoney(state.balance)}</span>. <a href="/wallet" className="font-semibold text-ink underline underline-offset-4">To&apos;ldirish</a></>
                )}
              </p>
            )}
            <div className="flex flex-wrap gap-2 p-4">
              <div className="relative min-w-48 flex-1">
                <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <input type="search" aria-label="Ombordan qidirish" placeholder="Nomi yoki IMEI" className="input-field pl-10" value={query} onChange={(e) => setQuery(e.target.value)} />
              </div>
              <ImeiScanner label="Skanerlab sotish" onDetected={findScanned} />
            </div>
            {stock.length === 0 ? (
              <SectionMessage>{needle ? "Topilmadi." : "Ombor bo'sh."}</SectionMessage>
            ) : (
              <table className="stack-table w-full text-sm">
                <thead><tr className={THEAD_ROW}>{["Tovar", "Soni", "Narx", ...(isOwner ? ["Tannarx"] : []), ""].map((h) => <th key={h} className={TH}>{h}</th>)}</tr></thead>
                <tbody className={TBODY}>
                  {stock.map((i) => (
                    <tr key={i.id}>
                      <td className={TD} data-full>
                        <p className="font-semibold text-ink">{i.model}</p>
                        {i.imei && <p className="font-mono text-xs text-muted">{i.imei}</p>}
                        {i.supplier && <p className="text-xs text-muted">{i.supplier}</p>}
                      </td>
                      <td className={TD} data-label="Soni">{i.qty}</td>
                      <td className={`${TD} whitespace-nowrap font-mono font-semibold`} data-label="Narx">{formatMoney(i.price)}</td>
                      {i.cost !== null && <td className={`${TD} whitespace-nowrap font-mono text-muted`} data-label="Tannarx">{formatMoney(i.cost)}</td>}
                      <td className={TD} data-full>
                        <div className="flex flex-wrap gap-2">
                          <button type="button" onClick={() => setDialog({ kind: "sell", item: i })} className="btn-success px-3 text-xs"><ShoppingCart aria-hidden className="h-4 w-4" />Sotish</button>
                          {i.imei && <button type="button" onClick={() => startInstallment(i)} className={BTN}><ArrowRight aria-hidden className="h-4 w-4" />Nasiyaga</button>}
                          {isOwner && (
                            <>
                              <button type="button" onClick={() => setDialog({ kind: "price", item: i })} className={BTN} aria-label={`${i.model}: narxni o'zgartirish`} title="Narxni o'zgartirish"><Pencil aria-hidden className="h-4 w-4" /></button>
                              {branches.length > 1 && <button type="button" onClick={() => setDialog({ kind: "move", item: i })} className={BTN} aria-label={`${i.model}: boshqa filialga ko'chirish`} title="Boshqa filialga ko'chirish"><Truck aria-hidden className="h-4 w-4" /></button>}
                              <button type="button" disabled={isBusy} onClick={() => void click({ action: "remove-stock", itemId: i.id }, `${i.model} ombordan o'chirilsinmi?${i.imei ? paidNote : ""}`, "Tovar o'chirildi.")} className={BTN} aria-label={`${i.model}: o'chirish`} title="O'chirish"><Trash2 aria-hidden className="h-4 w-4 text-bad" /></button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </PanelSection>

          <PanelSection id="sales" title="Sotuvlar" icon={Receipt}>
            {state.sales.length === 0 ? (
              <SectionMessage>Hali sotuv yo&apos;q.</SectionMessage>
            ) : (
              <table className="stack-table w-full text-sm">
                <thead><tr className={THEAD_ROW}>{["Tovar", "Vaqt", "Summa", ...(isOwner ? ["Foyda"] : []), "Turi", ""].map((h) => <th key={h} className={TH}>{h}</th>)}</tr></thead>
                <tbody className={TBODY}>
                  {state.sales.map((s) => (
                    <tr key={s.id} className={s.isReturned ? "opacity-60" : ""}>
                      <td className={TD} data-full><p className="font-semibold text-ink">{s.model}{s.qty > 1 && ` × ${s.qty}`}</p>{s.imei && <p className="font-mono text-xs text-muted">{s.imei}</p>}{s.buyer && <p className="text-xs text-muted">Xaridor: {s.buyer}</p>}</td>
                      <td className={TD} data-label="Vaqt">{when(s.createdAt)}<span className="block text-xs text-muted">{s.seller}</span></td>
                      <td className={`${TD} whitespace-nowrap font-mono font-semibold`} data-label="Summa">{formatMoney(s.price * s.qty)}</td>
                      {s.profit !== null && <td className={`${TD} whitespace-nowrap font-mono`} data-label="Foyda">{s.isReturned ? "—" : formatMoney(s.profit)}</td>}
                      <td className={TD} data-label="Turi">{s.kind === "INSTALLMENT" ? "Nasiya" : METHOD[s.method ?? "CASH"]}</td>
                      <td className={TD} data-full>
                        {s.isReturned ? <span className="badge-locked">Qaytarilgan</span> : isOwner && s.kind === "CASH" && (
                          <button type="button" onClick={() => setDialog({ kind: "return", sale: s })} className={BTN}>Qaytarish</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </PanelSection>

          {isOwner && <PanelSection id="staff" title="Xodimlar" icon={Users}><StaffPanel branches={branches} /></PanelSection>}
        </>
      )}

      {dialog?.kind === "open" && (
        <FormDialog title="Smenani ochish" icon={Banknote} submit="Ochish" onClose={() => setDialog(null)}
          fields={[{ key: "cash", label: "Kassadagi naqd pul (so'm)", kind: "money", initial: "0" }]}
          onSubmit={(v) => submit({ action: "open-shift", ...v }, "Smena ochildi.")} />
      )}
      {dialog?.kind === "close" && (
        <FormDialog title="Smenani yopish" icon={Banknote} submit="Yopish" onClose={() => setDialog(null)}
          fields={[{ key: "cash", label: "Kassadagi pulni sanab kiriting (so'm)", kind: "money" }]}
          onSubmit={(v) => submit({ action: "close-shift", ...v }, (r) => {
            const diff = Number(r.counted) - Number(r.expected);
            return `Smena yopildi. ${diff === 0 ? "Kassa to'g'ri chiqdi." : diff < 0 ? `Kassada ${formatMoney(-diff)} kam.` : `Kassada ${formatMoney(diff)} ortiq.`}`;
          })} />
      )}
      {(dialog?.kind === "in" || dialog?.kind === "out") && (
        <FormDialog key={dialog.kind} title={dialog.kind === "in" ? "Kassaga kirim" : "Kassadan chiqim"} icon={Banknote} submit="Saqlash" onClose={() => setDialog(null)}
          fields={[{ key: "amount", label: "Summa (so'm)", kind: "money", min: 1 }, ...(dialog.kind === "out" ? [{ key: "category", label: "Turi", options: OUT_KINDS }] : []), { key: "note", label: dialog.kind === "in" ? "Qayerdan" : "Nimaga" }]}
          onSubmit={(v) => submit({ action: "cash", note: v.note, category: v.category, amount: dialog.kind === "in" ? v.amount : -Number(v.amount) }, "Saqlandi.")} />
      )}
      {dialog?.kind === "branch" && (
        <FormDialog title="Filial qo'shish" icon={Store} submit="Qo'shish" onClose={() => setDialog(null)}
          fields={[{ key: "name", label: "Filial nomi" }]} onSubmit={(v) => submit({ action: "add-branch", ...v }, "Filial qo'shildi.")} />
      )}
      {dialog?.kind === "stock" && (
        <FormDialog title="Aksessuar kiritish" icon={Boxes} submit="Omborga qo'shish" onClose={() => setDialog(null)}
          fields={[
            { key: "model", label: "Nomi" },
            { key: "qty", label: "Soni", kind: "count", min: 1, max: 10_000, initial: "1" },
            { key: "cost", label: "Tannarxi, bir dona (so'm)", kind: "money" },
            { key: "price", label: "Sotish narxi, bir dona (so'm)", kind: "money", min: 1 },
            { key: "supplier", label: "Ta'minotchi", optional: true },
          ]}
          onSubmit={(v) => submit({ action: "add-stock", ...v }, `${v.model} omborga qo'shildi.`)} />
      )}
      {dialog?.kind === "phones" && (
        <PhonesDialog branchId={branchId} onClose={() => setDialog(null)} onAdded={(count, isDone) => {
          void load();
          if (count > 0) setNotice({ tone: "ok", text: `${count} ta telefon omborga qo'shildi.` });
          if (isDone) setDialog(null);
        }} />
      )}
      {dialog?.kind === "return" && (
        <FormDialog title="Sotuvni qaytarish" icon={Undo2} submit="Qaytarish" onClose={() => setDialog(null)}
          fields={dialog.sale.buyer ? [{ key: "code", label: "Xaridorga kelgan SMS kod", kind: "code", optional: true }] : []}
          hint={() => (
            <>
              <p className="rounded-2xl bg-surface-2 px-4 py-3 text-sm text-ink">{dialog.sale.model}: {formatMoney(dialog.sale.price * dialog.sale.qty)} mijozga qaytariladi va kassadan chiqadi.</p>
              {dialog.sale.buyer && (
                <>
                  <SendCode body={{ action: "return-code", saleId: dialog.sale.id }} />
                  <p className="text-sm text-muted">Telefon xaridor nomida: {dialog.sale.buyer}. Kod kiritilsa, telefon uning hisobidan chiqadi va to&apos;lov hamyonga qaytadi. Kodsiz qaytarsangiz, telefon xaridor nomida qoladi va to&apos;lov qaytmaydi.</p>
                </>
              )}
            </>
          )}
          onSubmit={(v) => submit({ action: "return", saleId: dialog.sale.id, ...v }, (r) => (r.isFree ? "Sotuv qaytarildi." : "Sotuv qaytarildi, lekin telefon IMEGO'da xaridor nomida qoldi."))} />
      )}
      {dialog?.kind === "sell" && (
        <FormDialog title={dialog.item.model} icon={ShoppingCart} submit="Sotish" onClose={() => setDialog(null)}
          fields={[
            ...(dialog.item.imei ? [] : [{ key: "qty", label: `Soni (omborda ${dialog.item.qty})`, kind: "count" as const, min: 1, max: dialog.item.qty, initial: "1" }]),
            { key: "price", label: "Bir dona narxi (so'm)", kind: "money", min: isOwner ? 1 : dialog.item.price, initial: String(dialog.item.price) },
            { key: "method", label: "To'lov turi", options: METHODS },
            ...(dialog.item.imei && state?.hasImego ? [
              { key: "buyerPhone", label: "Xaridor raqami, nomiga yozish uchun", kind: "tel" as const, optional: true },
              { key: "buyerName", label: "Xaridor ismi", isHidden: (v: Record<string, string>) => !v.buyerPhone.trim() },
              { key: "code", label: "Xaridorga kelgan SMS kod", kind: "code" as const, isHidden: (v: Record<string, string>) => !v.buyerPhone.trim() },
            ] : []),
          ]}
          hint={(v) => (
            <>
              {v.buyerPhone?.trim() && <SendCode body={{ action: "buyer-code", branchId, itemId: dialog.item.id, buyerPhone: v.buyerPhone, buyerName: v.buyerName }} />}
              <p className="rounded-2xl bg-surface-2 px-4 py-3 text-sm text-ink">Jami: <span className="font-mono font-semibold">{formatMoney(Number(v.price) * Number(v.qty ?? 1))}</span>{dialog.item.imei && paidNote && <span className="block text-muted">{paidNote.trim()}</span>}</p>
            </>
          )}
          onSubmit={(v) => submit({ action: "sell", qty: 1, ...v, itemId: dialog.item.id }, `${dialog.item.model} sotildi.`)} />
      )}
      {dialog?.kind === "price" && (
        <FormDialog title={dialog.item.model} icon={Pencil} submit="Saqlash" onClose={() => setDialog(null)}
          fields={[{ key: "price", label: "Yangi narx (so'm)", kind: "money", min: 1, initial: String(dialog.item.price) }]}
          onSubmit={(v) => submit({ action: "set-price", ...v, itemId: dialog.item.id }, "Narx o'zgardi.")} />
      )}
      {dialog?.kind === "move" && (
        <FormDialog title={dialog.item.model} icon={Truck} submit="Ko'chirish" onClose={() => setDialog(null)}
          fields={[{ key: "toBranchId", label: "Qaysi filialga", options: branches.filter(([id]) => id !== branchId) }]}
          onSubmit={(v) => submit({ action: "move-stock", ...v, itemId: dialog.item.id }, "Tovar ko'chirildi.")} />
      )}
    </PanelShell>
  );
}
