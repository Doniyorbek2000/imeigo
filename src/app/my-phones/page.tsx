"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, ChevronRight, Download, Handshake, Loader2, LogOut, Smartphone, Users } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { BRAND_MARK_DATA_URI } from "@/lib/brand-mark";
import { isStandalone } from "@/components/install/useInstallPrompt";
import { AccountCard } from "@/components/owner/AccountCard";
import { AddPhoneForm } from "@/components/owner/AddPhoneForm";
import { HandoverPanel } from "@/components/owner/HandoverPanel";
import { OwnerAuth } from "@/components/owner/OwnerAuth";
import { PhoneCard } from "@/components/owner/PhoneCard";
import type { OwnedPhoneView } from "@/lib/owner";

type Session = { name: string; partnerStoreId?: string | null } | null;

/** "Mening telefonlarim": sign in by phone, save your own IMEIs, report theft in one tap. */
export default function MyPhonesPage() {
  const { t } = useApp();
  const m = t.myPhones;
  const [session, setSession] = useState<Session | undefined>(undefined);
  const [phones, setPhones] = useState<OwnedPhoneView[] | null>(null);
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
      setPhones(((await res.json()) as { phones: OwnedPhoneView[] }).phones);
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    }
  }, []);

  const loadSession = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      const data = (await res.json()) as { session: Session };
      setSession(data.session);
      if (data.session) await loadPhones();
    } catch {
      setSession(null);
      setLoadFailed(true);
    }
  }, [loadPhones]);

  useEffect(() => {
    void loadSession();
  }, [loadSession]);

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    setSession(null);
    setPhones(null);
    setNotice(null);
  };

  const refresh = async (message: string) => {
    setNotice(message);
    await loadPhones();
  };

  const noticeBanner = notice && (
    <p
      role="status"
      className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-100 px-4 py-3 text-sm font-semibold text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
    >
      <CheckCircle2 aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
      {notice}
    </p>
  );

  return (
    <div
      className={`mx-auto px-4 py-8 standalone:py-5 sm:px-6 sm:py-12 ${session === null ? "max-w-5xl" : "max-w-3xl"}`}
    >
      {session === undefined ? (
        <p className="flex items-center justify-center gap-2 py-16 text-sm text-slate-600 dark:text-slate-400">
          <Loader2 aria-hidden className="h-4 w-4 animate-spin" />
          {m.loading}
        </p>
      ) : session === null ? (
        <div className="flex flex-col gap-6">
          {noticeBanner}
          <div className="grid items-start gap-6 md:grid-cols-2 md:gap-8">
            {/* Kit screen 1 (onboarding): navy identity card, brand line, headline and the promise. */}
            <section className="flex flex-col items-center gap-4 rounded-3xl bg-blue-950 p-6 text-center text-white sm:p-8 md:sticky md:top-24 dark:bg-slate-800 dark:text-blue-100">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={BRAND_MARK_DATA_URI} alt="" width={72} height={72} className="h-[72px] w-[72px]" />
              <p className="font-display text-sm font-extrabold tracking-wide text-white">
                IME<span className="text-blue-400">GO</span>
              </p>
              <h1 className="text-2xl font-bold leading-[30px] tracking-[-0.25px] text-balance text-white sm:text-[28px] sm:leading-[34px]">
                {m.title}
              </h1>
              <p className="text-sm leading-5 text-pretty text-slate-200 dark:text-slate-300">{m.intro}</p>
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
        <div className="flex flex-col gap-4 sm:gap-6">
          {/* Kit screen 6 header bar: title + caption, action on the right; edge-to-edge in the app shell. */}
          <header className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4 standalone:-mx-4 standalone:-mt-5 standalone:bg-white standalone:px-4 standalone:pt-5 standalone:sm:-mx-6 standalone:sm:px-6 dark:border-slate-800 dark:standalone:bg-slate-900">
            <div className="min-w-0 flex-1">
              <h1 className="text-xl font-bold leading-[26px] tracking-[-0.15px] text-slate-900 sm:text-2xl dark:text-slate-100">{m.title}</h1>
              <p className="mt-1 text-xs leading-4 text-slate-600 sm:text-sm sm:leading-5 dark:text-slate-400">{m.intro}</p>
              <button
                type="button"
                aria-expanded={showHandover}
                aria-controls="handover-panel"
                onClick={() => {
                  setShowHandover((v) => !v);
                  requestAnimationFrame(() => document.getElementById("handover-panel")?.scrollIntoView({ behavior: "smooth", block: "start" }));
                }}
                className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white transition hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              >
                <Handshake aria-hidden className="h-4 w-4" />
                {m.handover.title}
              </button>
            </div>
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-slate-100 px-4 text-sm font-semibold text-slate-900 transition hover:bg-slate-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <LogOut aria-hidden className="h-4 w-4" />
              {m.logout}
            </button>
          </header>
          {noticeBanner}
          {showHandover && (
            <div id="handover-panel" className="scroll-mt-24">
              <HandoverPanel onDone={loadPhones} isStore={Boolean(session.partnerStoreId)} />
            </div>
          )}
          {loadFailed && (
            <p role="alert" className="rounded-xl border border-rose-200 bg-rose-100 px-4 py-3 text-sm font-semibold text-rose-900 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
              {m.errors.GENERIC}
            </p>
          )}
          <AddPhoneForm key={forOther ? "other" : "own"} forOther={forOther} onAdded={() => refresh(m.added)} />
          <button
            type="button"
            onClick={() => setForOther((v) => !v)}
            className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-xl bg-slate-100 px-4 text-sm font-semibold text-slate-900 transition hover:bg-slate-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            {forOther ? <Smartphone aria-hidden className="h-4 w-4" /> : <Users aria-hidden className="h-4 w-4" />}
            {forOther ? m.addTitle : m.addOtherTitle}
          </button>
          {phones === null ? (
            <p className="flex items-center justify-center gap-2 py-8 text-sm text-slate-600 dark:text-slate-400">
              <Loader2 aria-hidden className="h-4 w-4 animate-spin" />
              {m.loading}
            </p>
          ) : phones.length === 0 ? (
            <p className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
              <Smartphone aria-hidden className="h-6 w-6 text-slate-400 dark:text-slate-500" />
              {m.empty}
            </p>
          ) : (
            <ul className="flex flex-col gap-4">
              {phones.map((p) => (
                <PhoneCard key={p.id} phone={p} onChanged={refresh} />
              ))}
            </ul>
          )}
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
              className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-blue-200 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 sm:p-5 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-blue-500/30 dark:hover:bg-blue-500/10"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300">
                <Download aria-hidden className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-base font-semibold leading-[22px] text-slate-900 dark:text-slate-100">{m.installTitle}</span>
                <span className="block text-xs leading-4 text-slate-600 dark:text-slate-400">{m.installText}</span>
              </span>
              <ChevronRight aria-hidden className="h-5 w-5 shrink-0 text-slate-500 dark:text-slate-400" />
            </Link>
          )}
        </div>
      )}
      <p className="mt-8 text-center text-xs">
        <Link href="/privacy" className="inline-flex min-h-11 items-center text-slate-500 underline-offset-4 hover:underline dark:text-slate-400">
          {t.footer.privacy}
        </Link>
      </p>
    </div>
  );
}
