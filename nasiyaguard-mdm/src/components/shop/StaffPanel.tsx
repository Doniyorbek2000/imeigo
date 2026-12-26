"use client";

import { useCallback, useEffect, useState } from "react";
import { KeyRound, UserPlus } from "lucide-react";
import { errorText, Modal } from "@/components/ui";
import { SectionMessage, TBODY, TD, TH, THEAD_ROW } from "@/components/PanelShell";
import { BASE_PATH } from "@/lib/base-path";
import type { StaffRow } from "@/lib/staff";
import { FormDialog } from "./FormDialog";

const ROLES: [string, string][] = [["STORE_SELLER", "Sotuvchi"], ["STORE_COLLECTOR", "Undiruvchi"]];
const OFFLINE = "Server bilan aloqa yo'q. Qayta urinib ko'ring.";

export function StaffPanel({ branches }: { branches: [string, string][] }) {
  const [staff, setStaff] = useState<StaffRow[] | null>(null);
  const [error, setError] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const [login, setLogin] = useState<{ phone: string; password: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`${BASE_PATH}/api/shop/staff`);
      if (!res.ok) return setError(await errorText(res));
      setStaff(((await res.json()) as { staff: StaffRow[] }).staff);
      setError("");
    } catch {
      setError(OFFLINE);
    }
  }, []);
  useEffect(() => void load(), [load]);

  async function send(body: object, phone: string): Promise<string | null> {
    try {
      const res = await fetch(`${BASE_PATH}/api/shop/staff`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!res.ok) return await errorText(res);
      const { password } = (await res.json()) as { password?: string };
      if (password) setLogin({ phone, password });
      await load();
      return null;
    } catch {
      return OFFLINE;
    }
  }

  async function change(row: StaffRow, action: "password" | "disable" | "enable") {
    if (action === "password" && !confirm(`${row.name} uchun yangi parol yaratilsinmi? Eski parol ishlamay qoladi.`)) return;
    if (action === "disable" && !confirm(`${row.name} endi panelga kira olmaydi. Davom etilsinmi?`)) return;
    setError((await send({ action, id: row.id }, row.phone)) ?? "");
  }

  return (
    <>
      <div className="p-4">
        <button type="button" onClick={() => setIsAdding(true)} className="btn-primary"><UserPlus aria-hidden className="h-4 w-4" />Xodim qo&apos;shish</button>
        {error && <p role="alert" className="mt-3 text-sm font-medium text-bad">{error}</p>}
      </div>
      {!staff ? (
        !error && <SectionMessage isLoading>Yuklanmoqda...</SectionMessage>
      ) : staff.length === 0 ? (
        <SectionMessage>Hali xodim qo&apos;shilmagan.</SectionMessage>
      ) : (
        <table className="stack-table w-full text-sm">
          <thead><tr className={THEAD_ROW}>{["Xodim", "Lavozim", "Filial", "Holat", ""].map((h) => <th key={h} className={TH}>{h}</th>)}</tr></thead>
          <tbody className={TBODY}>
            {staff.map((s) => (
              <tr key={s.id}>
                <td className={TD} data-full><p className="font-semibold text-ink">{s.name}</p><p className="font-mono text-xs text-muted">{s.phone}</p></td>
                <td className={TD} data-label="Lavozim">{ROLES.find(([r]) => r === s.role)?.[1]}</td>
                <td className={TD} data-label="Filial">{branches.find(([id]) => id === (s.branchId ?? ""))?.[1]}</td>
                <td className={TD} data-label="Holat"><span className={s.isDisabled ? "badge-locked" : "badge-active"}>{s.isDisabled ? "Kirishi yopilgan" : "Ishlaydi"}</span></td>
                <td className={TD} data-full>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => void change(s, "password")} className="btn-secondary px-3 text-xs">Yangi parol</button>
                    <button type="button" onClick={() => void change(s, s.isDisabled ? "enable" : "disable")} className="btn-secondary px-3 text-xs">
                      {s.isDisabled ? "Kirishni ochish" : "Kirishni yopish"}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {isAdding && (
        <FormDialog
          title="Xodim qo'shish" icon={UserPlus} submit="Qo'shish" onClose={() => setIsAdding(false)}
          fields={[
            { key: "name", label: "Ismi" },
            { key: "phone", label: "Telefoni (login bo'ladi)", kind: "tel" },
            { key: "role", label: "Lavozim", options: ROLES },
            { key: "branchId", label: "Filial", options: branches },
          ]}
          hint={(v) => (
            <p className="text-xs leading-5 text-muted">
              {v.role === "STORE_SELLER"
                ? "Sotuvchi sotadi, kassani yuritadi, to'lov qabul qiladi. Tannarx va foydani ko'rmaydi, telefonni bloklay olmaydi."
                : "Undiruvchi kechikkan mijozlar bilan ishlaydi, telefonni bloklaydi va ochadi, to'lov qabul qiladi. Sota olmaydi."}
            </p>
          )}
          onSubmit={async (v) => {
            const failed = await send({ action: "add", ...v }, String(v.phone));
            if (!failed) setIsAdding(false);
            return failed;
          }}
        />
      )}
      {login && (
        <Modal title="Kirish ma'lumotlari" icon={KeyRound} onClose={() => setLogin(null)} size="max-w-md">
          <div className="space-y-4 text-sm text-ink">
            <p>Xodimga bering. <strong>Parol faqat hozir ko&apos;rinadi</strong>, keyin yangisini yaratish kerak bo&apos;ladi.</p>
            <dl className="space-y-2 rounded-2xl bg-surface-2 p-4">
              <div><dt className="text-xs text-muted">Login</dt><dd className="font-mono font-semibold">{login.phone}</dd></div>
              <div><dt className="text-xs text-muted">Parol</dt><dd className="select-all font-mono text-lg font-semibold">{login.password}</dd></div>
            </dl>
            <p className="text-xs text-muted">Kirish: Do&apos;kon kabineti sahifasidagi &quot;NasiyaGuard login&quot; qismi.</p>
          </div>
        </Modal>
      )}
    </>
  );
}
