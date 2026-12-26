"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, ChevronRight, Download, Handshake, Loader2, Plus, ShieldAlert, ShieldCheck, Smartphone, Users, type LucideIcon } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { AppScreenHeader } from "@/components/app/AppScreenHeader";
import { ShieldBadge } from "@/components/app/ShieldBadge";
import { isStandalone } from "@/components/install/useInstallPrompt";
import { AccountCard } from "@/components/owner/AccountCard";
import { AddPhoneForm } from "@/components/owner/AddPhoneForm";
import { ContractsPanel } from "@/components/owner/ContractsPanel";
import { HandoverPanel } from "@/components/owner/HandoverPanel";
import { InstallmentsPanel } from "@/components/owner/InstallmentsPanel";
import { OwnerAuth } from "@/components/owner/OwnerAuth";
import { PhoneCard } from "@/components/owner/PhoneCard";
import { CARD, CTA, TILE, TONE } from "@/components/owner/styles";
import type { OwnedPhoneView } from "@/lib/owner";
import { ScreenGlow } from "@/components/app/ScreenGlow";

type Session = { name: string; partnerStoreId?: string | null } | null;

/** "Mening telefonlarim": sign in by phone, save your own IMEIs, report theft in one tap. */
export default function MyPhonesPage() {
  const { t } = useApp();
  const m = t.myPhones;
  const [session, setSession] = useState<Session | undefined>(undefined);
  const [phones, setPhones] = useState<OwnedPhoneView[] | null>(null);
  const [removePrice, setRemovePrice] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [isApp, setIsApp] = useState(true);
  // "Boshqa shaxs telefoni" tile opens /my-phones?for=other: the form then asks for the holder's name and number.
  const [forOther, setForOther] = useState(false);
  // The "register to a buyer" panel opens from the header button.
  const [showHandover, setShowHandover] = useState(false);

  useEffect(() => {
    setIsApp(isStandalone());
    setForOther(new URLSearchParams(window.location.search).get("for") === "other");
  }, []);

  const loadPhones = useCallback(async () => {
    try {
      const res = await fetch("/api/my-phones", { cache: "no-store" });
      if (res.status === 401) {
        setSession(null);
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { phones: OwnedPhoneView[]; removePrice?: number };
      setPhones(data.phones);
      setRemovePrice(data.removePrice ?? 0);
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    }
  }, []);

  const loadSession = useCallback(async () => {
    try {
      // In parallel, not one after the other: a signed-out user's phones request just answers 401.
      const [res] = await Promise.all([fetch("/api/auth/me", { cache: "no-store" }), loadPhones()]);
      const data = (await res.json()) as { session: Session };
      setSession(data.session);
    } catch {
      setSession(null);
      setLoadFailed(true);
    }
  }, [loadPhones]);

  useEffect(() => {
    void loadSession();
  }, [loadSession]);


  const refresh = async (message: string) => {
    setNotice(message);
    await loadPhones();
  };

  const scrollToForm = () => document.getElementById("add-phone")?.scrollIntoView({ behavior: "smooth", block: "start" });

  const noticeBanner = notice && (
    <p
      role="status"
      className="flex items-start gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
    >
      <CheckCircle2 aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
      {notice}
    </p>
  );

  return (
    <div
      className={`relative isolate mx-auto space-y-4 px-4 pb-6 pt-4 standalone:pt-[calc(env(safe-area-inset-top)+1rem)] sm:px-6 sm:py-10 ${session === null ? "max-w-md md:max-w-5xl" : "max-w-md sm:max-w-2xl"}`}
    >
      {/* Mint glow behind the heading, as on the profile and history screens. */}
      <ScreenGlow />
      <div>
        <AppScreenHeader title={m.title} backHref="/profile" backInAppOnly />
        <p className="mt-0.5 text-center text-sm text-slate-600 dark:text-slate-400">{m.subtitle}</p>
      </div>

      {session === undefined ? (
        <p className="flex items-center justify-center gap-2 py-16 text-sm text-slate-600 dark:text-slate-400">
          <Loader2 aria-hidden className="h-4 w-4 animate-spin" />
          {m.loading}
        </p>
      ) : session === null ? (
        <div className="flex flex-col gap-4">
          {noticeBanner}
          <div className="grid items-start gap-4 md:grid-cols-2 md:gap-8">
            {/* Onboarding hero: the shield, brand line, headline and the promise. */}
            <section className="relative flex flex-col items-center gap-3 overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-teal-500 via-teal-700 to-teal-900 p-6 text-center text-white shadow-[0_18px_40px_-18px_rgba(15,118,110,0.7)] sm:p-8 md:sticky md:top-24">
              <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-white/10" />
              <ShieldBadge className="h-24 w-24 drop-shadow-[0_10px_18px_rgba(0,0,0,0.3)]" />
              <p className="font-display text-sm font-extrabold tracking-wide">
                IME<span className="text-emerald-200">GO</span>
              </p>
              <h2 className="text-2xl font-extrabold leading-[30px] text-balance sm:text-[28px] sm:leading-[34px]">{m.title}</h2>
              <p className="text-sm leading-5 text-pretty text-teal-50/90">{m.intro}</p>
            </section>
            <OwnerAuth
              onAuthenticated={async () => {
                setNotice(null);
                await loadSession();
              }}
            />
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {/* Sign-out lives on the profile screen (user's request, 2026-12-18). */}
          <button
            type="button"
            aria-expanded={showHandover}
            aria-controls="handover-panel"
            onClick={() => {
              setShowHandover((v) => !v);
              requestAnimationFrame(() => document.getElementById("handover-panel")?.scrollIntoView({ behavior: "smooth", block: "start" }));
            }}
            className={`flex min-h-14 w-full items-center justify-center gap-3 rounded-2xl px-5 text-base font-bold transition-transform active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 ${CTA}`}
          >
            <Handshake aria-hidden className="h-6 w-6" />
            {m.handover.title}
          </button>
          {noticeBanner}
          {showHandover && (
            <div id="handover-panel" className="scroll-mt-24">
              <HandoverPanel onDone={loadPhones} isStore={Boolean(session.partnerStoreId)} />
            </div>
          )}
          {loadFailed && (
            <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-900 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
              {m.errors.GENERIC}
            </p>
          )}
          {phones && phones.length > 0 && <PhoneStats phones={phones} />}
          <ContractsPanel />
          <InstallmentsPanel />
          {phones === null ? (
            <p className="flex items-center justify-center gap-2 py-8 text-sm text-slate-600 dark:text-slate-400">
              <Loader2 aria-hidden className="h-4 w-4 animate-spin" />
              {m.loading}
            </p>
          ) : phones.length === 0 ? (
            <div className={`flex flex-col items-center px-6 py-8 text-center ${CARD}`}>
              <ShieldBadge className="h-24 w-24 drop-shadow-[0_8px_14px_rgba(15,118,110,0.35)]" />
              <p className="mt-3 font-display text-lg font-extrabold text-slate-900 dark:text-white">{m.empty}</p>
              <button
                type="button"
                onClick={scrollToForm}
                className={`mt-5 inline-flex min-h-12 items-center gap-2 rounded-2xl px-6 text-sm font-bold transition-transform active:scale-95 ${CTA}`}
              >
                <Plus aria-hidden className="h-4 w-4" />
                {m.addTitle}
              </button>
            </div>
          ) : (
            <ul className="flex flex-col gap-3">
              {phones.map((p) => (
                <PhoneCard key={p.id} phone={p} removePrice={removePrice} onChanged={refresh} />
              ))}
            </ul>
          )}
          <div id="add-phone" className="flex scroll-mt-24 flex-col gap-3">
            <AddPhoneForm key={forOther ? "other" : "own"} forOther={forOther} onAdded={() => refresh(m.added)} />
            <button
              type="button"
              onClick={() => setForOther((v) => !v)}
              className="inline-flex min-h-11 items-center justify-center gap-2 self-center rounded-full border border-teal-200 bg-white/90 px-5 text-sm font-semibold text-teal-800 shadow-sm transition-colors hover:bg-teal-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 dark:border-teal-500/30 dark:bg-slate-900 dark:text-teal-300 dark:hover:bg-teal-500/10"
            >
              {forOther ? <Smartphone aria-hidden className="h-4 w-4" /> : <Users aria-hidden className="h-4 w-4" />}
              {forOther ? m.addTitle : m.addOtherTitle}
            </button>
          </div>
          <AccountCard
            onNotice={setNotice}
            onDeleted={() => {
              setSession(null);
              setPhones(null);
              setNotice(m.accDeleted);
            }}
          />
          {!isApp && (
            <Link
              href="/install"
              className={`flex items-center gap-3 p-4 transition-colors hover:bg-teal-50/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 sm:p-5 dark:hover:bg-teal-500/10 ${CARD}`}
            >
              <span aria-hidden className={`${TILE} ${TONE.blue}`}>
                <Download className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-base font-bold leading-[22px] text-slate-900 dark:text-slate-100">{m.installTitle}</span>
                <span className="block text-xs leading-4 text-slate-600 dark:text-slate-400">{m.installText}</span>
              </span>
              <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-50 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300">
                <ChevronRight className="h-4 w-4" />
              </span>
            </Link>
          )}
        </div>
      )}
      <p className="text-center text-xs">
        <Link href="/privacy" className="inline-flex min-h-11 items-center text-slate-500 underline-offset-4 hover:underline dark:text-slate-400">
          {t.footer.privacy}
        </Link>
      </p>
    </div>
  );
}

/** Three counters on top of the list: all phones, saved ones, ones with an open report. */
function PhoneStats({ phones }: { phones: OwnedPhoneView[] }) {
  const { t } = useApp();
  const s = t.myPhones.stats;
  const reported = phones.filter((p) => p.reportState === "PENDING" || p.reportState === "PUBLISHED").length;
  const saved = phones.filter((p) => p.reportState === "NONE").length;
  const tiles: Array<{ label: string; value: number; icon: LucideIcon; badge: string }> = [
    { label: s.total, value: phones.length, icon: Smartphone, badge: "bg-teal-100 text-teal-700 dark:bg-teal-500/20 dark:text-teal-300" },
    { label: s.saved, value: saved, icon: ShieldCheck, badge: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300" },
    { label: s.reported, value: reported, icon: ShieldAlert, badge: "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300" },
  ];
  return (
    <dl className={`grid grid-cols-3 gap-1 p-1.5 ${CARD}`}>
      {tiles.map(({ label, value, icon: Icon, badge }) => (
        <div key={label} className="flex min-h-16 items-center justify-center gap-2 px-1.5">
          <span aria-hidden className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${badge}`}>
            <Icon className="h-4.5 w-4.5" />
          </span>
          <div className="flex min-w-0 flex-col-reverse text-left">
            <dt className="mt-1 text-[11px] font-medium leading-tight text-slate-600 dark:text-slate-400">{label}</dt>
            <dd className="font-display text-lg font-extrabold leading-none text-slate-900 dark:text-white">{value}</dd>
          </div>
        </div>
      ))}
    </dl>
  );
}
