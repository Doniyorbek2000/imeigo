"use client";

import { useState, useEffect, useCallback } from "react";
import { BadgeCheck, Plus, RefreshCw, ShieldOff, Store as StoreIcon, Zap } from "lucide-react";
import { BASE_PATH } from "@/lib/base-path";
import { CreateStoreModal } from "@/components/CreateStoreModal";
import {
  FullScreenLoader, LoginCard, NoticeBar, WrongRole, errorText, logout, type Notice, type SessionUser,
} from "@/components/ui";
import { PanelSection, PanelShell, SectionMessage, StatTiles, TBODY, TD, TH, THEAD_ROW } from "@/components/PanelShell";

interface Store {
  id: string;
  name: string;
  ownerName: string;
  phone: string;
  city: string;
  licenseCredits: number;
  isVerified: boolean;
  createdAt: string;
}

interface AdminOverview {
  totalStores: number;
  verifiedStores: number;
  totalDevices: number;
  lockedDevices: number;
  activeDevices: number;
  stores: Store[];
}

type StorePatch = { credits: number } | { isVerified: boolean };

export default function SuperAdminPage() {
  const [session, setSession] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<AdminOverview | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [creditsInput, setCreditsInput] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const isSuperAdmin = session?.role === "SUPER_ADMIN";

  useEffect(() => {
    fetch(`${BASE_PATH}/api/auth/me`)
      .then((r) => r.json())
      .then((d: { user?: SessionUser }) => setSession(d.user ?? null))
      .catch(() => setSession(null))
      .finally(() => setLoading(false));
  }, []);

  const loadData = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const res = await fetch(`${BASE_PATH}/api/super-admin`);
      if (!res.ok) {
        setNotice({ tone: "error", text: `Ma'lumot yuklanmadi: ${await errorText(res)}` });
        return;
      }
      setData((await res.json()) as AdminOverview);
    } catch {
      setNotice({ tone: "error", text: "Server bilan aloqa yo'q. Qayta urinib ko'ring." });
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (isSuperAdmin) void loadData();
  }, [isSuperAdmin, loadData]);

  async function handleLogout() {
    await logout();
    setSession(null);
    setData(null);
    setNotice(null);
  }

  // Sends only the field being changed, so toggling verification never touches credits.
  async function updateStore(store: Store, patch: StorePatch, okText: string) {
    setBusyId(store.id);
    try {
      const res = await fetch(`${BASE_PATH}/api/super-admin/stores/${store.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        setNotice({ tone: "error", text: `${store.name}: ${await errorText(res)}` });
        return;
      }
      setNotice({ tone: "ok", text: okText });
      setCreditsInput((p) => Object.fromEntries(Object.entries(p).filter(([id]) => id !== store.id)));
      await loadData();
    } catch {
      setNotice({ tone: "error", text: "Server bilan aloqa yo'q. O'zgarish saqlanmadi." });
    } finally {
      setBusyId(null);
    }
  }

  function saveCredits(e: React.FormEvent, store: Store) {
    e.preventDefault();
    const credits = Number(creditsInput[store.id] ?? store.licenseCredits);
    if (!Number.isInteger(credits) || credits < 0) {
      setNotice({ tone: "error", text: "Kredit 0 yoki undan katta butun son bo'lishi kerak." });
      return;
    }
    void updateStore(store, { credits }, `${store.name}: kredit ${credits} ga o'zgartirildi.`);
  }

  if (loading) return <FullScreenLoader />;

  if (!session) {
    return (
      <LoginCard
        icon={Zap}
        title="Super Admin panel"
        subtitle="Faqat platforma administratorlari uchun"
        demoAccounts={[["superadmin@nasiyaguard.uz", "SuperAdmin123!"]]}
        onLoggedIn={setSession}
      />
    );
  }

  if (!isSuperAdmin) {
    return (
      <WrongRole
        email={session.email}
        need="super admin"
        otherHref="/dashboard"
        otherLabel="Do'kon paneliga o'tish"
        onLogout={() => void handleLogout()}
      />
    );
  }

  const stores = data?.stores ?? [];
  const stats = [
    { label: "Jami do'konlar", value: data?.totalStores },
    { label: "Tasdiqlangan", value: data?.verifiedStores, tone: "text-ok" },
    { label: "Jami qurilma", value: data?.totalDevices, tone: "text-accent-ink" },
    { label: "Faol", value: data?.activeDevices, tone: "text-ok" },
    { label: "Bloklangan", value: data?.lockedDevices, tone: "text-bad" },
  ];

  return (
    <PanelShell
      caption="Super Admin"
      title="Super Admin"
      subtitle="Do'konlar, tasdiqlash va litsenziya kreditlari"
      email={session.email}
      nav={[{ href: "#stores", label: "Do'konlar", icon: StoreIcon }]}
      onLogout={() => void handleLogout()}
      actions={
        <>
          <button type="button" onClick={() => void loadData()} disabled={isRefreshing} className="btn-secondary">
            <RefreshCw aria-hidden className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`} />
            Yangilash
          </button>
          <button type="button" onClick={() => setIsCreateOpen(true)} className="btn-primary">
            <Plus aria-hidden className="h-4 w-4" />
            Do&apos;kon qo&apos;shish
          </button>
        </>
      }
    >
      <NoticeBar notice={notice} onClose={() => setNotice(null)} />

      {isCreateOpen && (
        <CreateStoreModal onClose={() => setIsCreateOpen(false)} onCreated={() => void loadData()} />
      )}

      <StatTiles label="Platforma ko'rsatkichlari" stats={stats} />

      <PanelSection id="stores" title={`Do'konlar (${stores.length})`} icon={StoreIcon}>
        {!data ? (
          <SectionMessage isLoading>Yuklanmoqda...</SectionMessage>
        ) : stores.length === 0 ? (
          <SectionMessage>Hali do&apos;kon yo&apos;q. Yuqoridagi &quot;Do&apos;kon qo&apos;shish&quot; tugmasini bosing.</SectionMessage>
        ) : (
          <div className="overflow-x-auto">
            <table className="stack-table w-full min-w-[52rem] text-sm">
              <thead>
                <tr className={THEAD_ROW}>
                  {["Do'kon", "Egasi / Tel", "Shahar", "Kredit", "Status", "Amallar"].map((h) => (
                    <th key={h} scope="col" className={TH}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className={TBODY}>
                {stores.map((s) => {
                  const isBusy = busyId === s.id;
                  const creditsId = `credits-${s.id}`;
                  return (
                    <tr key={s.id} className={`transition-colors hover:bg-surface-2/60 ${isBusy ? "opacity-60" : ""}`}>
                      <td data-full className={TD}>
                        <p className="font-semibold text-ink">{s.name}</p>
                        <p className="font-mono text-xs text-muted">{s.id}</p>
                      </td>
                      <td data-label="Egasi / Tel" className={TD}>
                        <p className="text-ink">{s.ownerName}</p>
                        <a href={`tel:${s.phone.replace(/[^\d+]/g, "")}`} className="text-xs text-muted hover:text-accent-ink">{s.phone}</a>
                      </td>
                      <td data-label="Shahar" className={`text-ink ${TD}`}>{s.city}</td>
                      <td data-label="Kredit" className={`whitespace-nowrap ${TD}`}>
                        <span className="font-mono font-semibold text-accent-ink">{s.licenseCredits}</span>
                        <span className="text-xs text-muted"> kredit</span>
                      </td>
                      <td data-label="Status" className={`whitespace-nowrap ${TD}`}>
                        {s.isVerified ? <span className="badge-active">Tasdiqlangan</span> : <span className="badge-warning">Kutilmoqda</span>}
                      </td>
                      <td data-full className={TD}>
                        <div className="flex flex-col gap-2 lg:min-w-[13rem]">
                          <form onSubmit={(e) => saveCredits(e, s)} className="flex gap-2">
                            <label htmlFor={creditsId} className="sr-only">{s.name} uchun kredit</label>
                            <input
                              id={creditsId}
                              type="number"
                              min={0}
                              step={1}
                              inputMode="numeric"
                              className="input-field w-24 py-1.5 font-mono text-xs"
                              value={creditsInput[s.id] ?? String(s.licenseCredits)}
                              onChange={(e) => setCreditsInput((p) => ({ ...p, [s.id]: e.target.value }))}
                            />
                            <button type="submit" disabled={isBusy} className="btn-primary px-3 text-xs">
                              Saqlash
                            </button>
                          </form>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void updateStore(
                                s,
                                { isVerified: !s.isVerified },
                                s.isVerified ? `${s.name}: tasdiq bekor qilindi.` : `${s.name} tasdiqlandi.`,
                              )
                            }
                            className={`btn-ghost px-3 text-xs ${
                              s.isVerified
                                ? "bg-bad-soft text-bad-ink hover:bg-bad-soft hover:text-bad-ink hover:brightness-95"
                                : "bg-ok-soft text-ok-ink hover:bg-ok-soft hover:text-ok-ink hover:brightness-95"
                            }`}
                          >
                            {s.isVerified ? <ShieldOff aria-hidden className="h-4 w-4" /> : <BadgeCheck aria-hidden className="h-4 w-4" />}
                            {s.isVerified ? "Tasdiqni bekor qilish" : "Tasdiqlash"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </PanelSection>
    </PanelShell>
  );
}
