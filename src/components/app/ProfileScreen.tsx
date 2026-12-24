"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Wallet,
  CalendarDays,
  ChevronRight,
  FileCheck2,
  Headphones,
  History,
  LayoutDashboard,
  Loader2,
  LogIn,
  LogOut,
  Pencil,
  Phone,
  Send,
  Settings,
  ShieldCheck,
  Smartphone,
  LockKeyhole,
  Store,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { useApp } from "../AppProvider";
import { useRecentChecks } from "../RecentChecks";
import { displayLogin, TELEGRAM_BOT_URL } from "@/lib/app-links";
import type { OwnedPhoneView } from "@/lib/owner";
import { ShieldBadge } from "./ShieldBadge";
import { ScreenGlow } from "./ScreenGlow";
import { unregisterPush } from "@/components/PushRegister";

type Session = { name: string; email: string; role: "USER" | "PARTNER" | "ADMIN" } | null;
/** tone: the coloured tile behind the menu icon. */
type MenuItem = { href: string; label: string; icon: LucideIcon; tone: string; external?: boolean; plain?: boolean };

const TONE = {
  green: "bg-gradient-to-br from-emerald-500 to-green-700",
  blue: "bg-gradient-to-br from-sky-500 to-blue-600",
  orange: "bg-gradient-to-br from-amber-400 to-orange-600",
  violet: "bg-gradient-to-br from-violet-200 to-violet-300 text-violet-700 dark:from-violet-500/40 dark:to-violet-600/40 dark:text-violet-100",
  teal: "bg-gradient-to-br from-teal-500 to-emerald-700",
  gold: "bg-gradient-to-br from-amber-300 to-yellow-600",
  indigo: "bg-gradient-to-br from-indigo-500 to-slate-700",
};

const CARD =
  "rounded-[1.75rem] border border-white bg-white/90 shadow-[0_10px_30px_-12px_rgba(13,148,136,0.25)] dark:border-slate-800 dark:bg-slate-900/90";
const ROW = "flex min-h-[3.75rem] w-full items-center gap-4 px-4 text-left transition-colors active:bg-teal-50/70 dark:active:bg-slate-800";

/** Kit screen _2: account card, counters, wallet, then the account menu. Guests get a sign-in card. */
export function ProfileScreen() {
  const { t } = useApp();
  const p = t.app.profile;
  const checks = useRecentChecks();
  const [session, setSession] = useState<Session | undefined>(undefined);
  const [phones, setPhones] = useState<OwnedPhoneView[]>([]);
  const [balance, setBalance] = useState<number | null>(null);
  const [telegramState, setTelegramState] = useState<"idle" | "busy" | "error">("idle");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/auth/me", { cache: "no-store" });
        const data = (await res.json()) as { session: Session };
        if (cancelled) return;
        setSession(data.session);
        // Stores own phones too (bought ones), and both roles pay from the wallet.
        if (data.session && data.session.role !== "ADMIN") {
          const [list, wallet] = await Promise.all([
            fetch("/api/my-phones", { cache: "no-store" }),
            fetch("/api/wallet", { cache: "no-store" }),
          ]);
          if (cancelled) return;
          if (list.ok) setPhones(((await list.json()) as { phones: OwnedPhoneView[] }).phones);
          if (wallet.ok) {
            const w = (await wallet.json()) as { balance?: number };
            if (!cancelled && typeof w.balance === "number") setBalance(w.balance);
          }
        }
      } catch {
        if (!cancelled) setSession(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const logout = async () => {
    await unregisterPush(); // needs the session, so before the sign-out request
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    // The offline copies of this account's phones and wallet must not outlive the session.
    navigator.serviceWorker?.controller?.postMessage("CLEAR_USER_DATA");
    setSession(null);
    setPhones([]);
  };

  // Binds this account to the bot (role menus + alerts); the link is one-time, so fetch it on tap.
  const connectTelegram = async () => {
    setTelegramState("busy");
    try {
      const res = await fetch("/api/auth/telegram-link", { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as { url?: string };
      if (!res.ok || !data.url) throw new Error(String(res.status));
      window.location.href = data.url;
      setTelegramState("idle");
    } catch {
      setTelegramState("error");
    }
  };

  const roleItems: MenuItem[] =
    session?.role === "PARTNER"
      ? [
          { href: "/partner", label: p.partnerPanel, icon: Store, tone: TONE.green },
          // One store account: this signs the store into the MDM panel (a separate app under /mdm, full page load).
          { href: "/api/auth/mdm-sso", label: p.installmentPanel, icon: LockKeyhole, tone: TONE.blue, plain: true },
        ]
      : session?.role === "ADMIN"
        ? [{ href: "/admin", label: p.adminPanel, icon: LayoutDashboard, tone: TONE.indigo }]
        : [{ href: "/my-phones", label: p.myPhones, icon: Smartphone, tone: TONE.green }];
  const menu: MenuItem[] = [
    ...roleItems,
    // The wallet has its own card with the balance; the menu keeps it only until the balance loads.
    ...(session && session.role !== "ADMIN" && balance === null
      ? [{ href: "/wallet", label: p.wallet, icon: Wallet, tone: TONE.teal }]
      : []),
    { href: "/history", label: p.history, icon: History, tone: TONE.orange },
    { href: TELEGRAM_BOT_URL, label: p.support, icon: Headphones, tone: TONE.violet, external: true },
    { href: "/settings", label: p.settings, icon: Settings, tone: TONE.teal },
    { href: "/privacy", label: p.privacy, icon: ShieldCheck, tone: TONE.gold },
  ];
  const openReports = phones.filter((ph) => ph.reportState === "PENDING" || ph.reportState === "PUBLISHED").length;
  const phonesHref = session?.role === "ADMIN" ? "/admin" : "/my-phones";
  // Each counter opens the screen it counts: saved phones (and their reports) or the check history.
  const stats = [
    { label: p.statPhones, value: phones.length, href: phonesHref, icon: Phone },
    { label: p.statChecks, value: checks.length, href: "/history", icon: FileCheck2 },
    { label: p.statReports, value: openReports, href: phonesHref, icon: CalendarDays },
  ];

  return (
    <div className="relative isolate mx-auto max-w-md space-y-4 px-4 pb-6 pt-2 standalone:pt-[calc(env(safe-area-inset-top)+0.5rem)] sm:py-8">
      {/* Mint glow behind the heading, as in the kit. */}
      <ScreenGlow />

      <header className="pb-1 pt-2 text-center">
        <h1 className="font-display text-[1.7rem] font-extrabold leading-tight text-slate-900 dark:text-white">{p.title}</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{p.subtitle}</p>
      </header>

      {session === undefined ? (
        <div role="status" aria-busy="true" className={`flex h-40 items-center justify-center ${CARD}`}>
          <Loader2 aria-hidden className="h-6 w-6 animate-spin text-teal-600" />
        </div>
      ) : session ? (
        <>
          <section className="relative rounded-[1.75rem] bg-gradient-to-r from-white via-teal-50 to-teal-300 p-4 pr-24 shadow-[0_14px_34px_-14px_rgba(13,148,136,0.45)] dark:from-slate-900 dark:via-teal-950 dark:to-teal-800">
            <ShieldBadge className="pointer-events-none absolute -right-1 -top-5 h-28 w-28 drop-shadow-[0_8px_14px_rgba(15,118,110,0.45)]" />
            <div className="flex items-center gap-4">
              <div className="relative shrink-0">
                <span
                  aria-hidden
                  className="flex h-[4.5rem] w-[4.5rem] items-center justify-center rounded-full border-[3px] border-teal-400 bg-gradient-to-br from-white to-teal-100 font-display text-3xl font-extrabold text-slate-900 shadow-[0_0_0_4px_rgba(255,255,255,0.8)] dark:from-slate-800 dark:to-teal-900 dark:text-white dark:shadow-none"
                >
                  {session.name.trim().charAt(0).toUpperCase() || <UserRound className="h-7 w-7" />}
                </span>
                <Link
                  href="/settings"
                  aria-label={p.settings}
                  className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-slate-900 text-white transition-transform active:scale-90 dark:border-slate-900 dark:bg-teal-500"
                >
                  <Pencil aria-hidden className="h-3.5 w-3.5" />
                </Link>
              </div>
              <div className="min-w-0">
                <p className="truncate font-display text-xl font-extrabold text-slate-900 dark:text-white">{session.name}</p>
                <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-slate-700 dark:text-slate-300">
                  <Phone aria-hidden className="h-4 w-4 shrink-0 text-teal-700 dark:text-teal-300" />
                  <span className="truncate tabular-nums">{displayLogin(session.email)}</span>
                </p>
              </div>
            </div>
          </section>

          <section className={`grid grid-cols-3 divide-x divide-slate-200 py-3 dark:divide-slate-800 ${CARD}`}>
            {stats.map(({ label, value, href, icon: Icon }) => (
              <Link
                key={label}
                href={href}
                className="mx-1 flex min-h-14 items-center justify-center gap-2 rounded-2xl px-1 transition-colors active:bg-teal-50 dark:active:bg-slate-800"
              >
                <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-teal-100 text-teal-700 dark:bg-teal-500/20 dark:text-teal-300">
                  <Icon className="h-5 w-5" />
                </span>
                <span className="min-w-0">
                  <span className="block font-display text-xl font-extrabold leading-none text-slate-900 dark:text-white">{value}</span>
                  <span className="mt-1 block truncate text-xs text-slate-600 dark:text-slate-400">{label}</span>
                </span>
              </Link>
            ))}
          </section>

          {balance !== null && (
            <Link
              href="/wallet"
              className="flex min-h-16 items-center gap-4 rounded-[1.75rem] border border-white bg-gradient-to-r from-teal-100 via-emerald-50 to-teal-100 px-4 shadow-[0_10px_30px_-12px_rgba(13,148,136,0.3)] transition-transform native-ios:hidden active:scale-[0.98] dark:border-slate-800 dark:from-teal-950 dark:via-slate-900 dark:to-teal-950"
            >
              <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-700 text-white shadow-md">
                <Wallet className="h-5 w-5" />
              </span>
              <span className="flex-1 text-base font-bold text-slate-900 dark:text-white">{p.wallet}</span>
              <span className="font-display text-xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                {p.walletAmount.replace("{amount}", balance.toLocaleString("ru-RU"))}
              </span>
              <ChevronRight aria-hidden className="h-5 w-5 text-slate-700 dark:text-slate-300" />
            </Link>
          )}
        </>
      ) : (
        <section className="relative overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-teal-500 to-teal-800 p-5 pr-24 text-white shadow-[0_14px_34px_-14px_rgba(13,148,136,0.6)]">
          <ShieldBadge className="pointer-events-none absolute -right-3 top-2 h-28 w-28 opacity-90" />
          <h2 className="relative text-lg font-bold text-white">{p.guestTitle}</h2>
          <p className="relative mt-1 text-sm text-teal-50">{p.guestText}</p>
          <Link href="/login" className="relative mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-bold text-teal-900 active:scale-95">
            <LogIn aria-hidden className="h-4 w-4" />
            {p.loginBtn}
          </Link>
        </section>
      )}

      <nav aria-label={p.title} className={`overflow-hidden px-1 ${CARD}`}>
        <ul className="divide-y divide-slate-200/80 dark:divide-slate-800">
          {menu.map(({ href, label, icon: Icon, tone, external, plain }) => {
            const inner = (
              <>
                <span aria-hidden className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-sm ${tone}`}>
                  <Icon className="h-5 w-5" />
                </span>
                <span className="flex-1 text-[15px] font-semibold text-slate-900 dark:text-white">{label}</span>
                <ChevronRight aria-hidden className="h-5 w-5 text-slate-500" />
              </>
            );
            return (
              <li key={href} className={href === "/wallet" ? "native-ios:hidden" : undefined}>
                {external || plain ? (
                  <a href={href} className={ROW} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
                    {inner}
                  </a>
                ) : (
                  <Link href={href} className={ROW}>
                    {inner}
                  </Link>
                )}
              </li>
            );
          })}
          {session && (
            <li>
              <button type="button" onClick={connectTelegram} disabled={telegramState === "busy"} className={`${ROW} disabled:opacity-60`}>
                <span aria-hidden className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-sm ${TONE.blue}`}>
                  {telegramState === "busy" ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
                </span>
                <span className="flex-1">
                  <span className="block text-[15px] font-semibold text-slate-900 dark:text-white">{p.telegram}</span>
                  {telegramState === "error" && (
                    <span role="alert" className="block text-xs text-rose-700 dark:text-rose-400">
                      {p.telegramError}
                    </span>
                  )}
                </span>
                <ChevronRight aria-hidden className="h-5 w-5 text-slate-500" />
              </button>
            </li>
          )}
        </ul>
      </nav>

      {session && (
        <button
          type="button"
          onClick={logout}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-[1.75rem] text-sm font-semibold text-rose-700 transition-colors active:bg-rose-50 dark:text-rose-400 dark:active:bg-rose-500/10"
        >
          <LogOut aria-hidden className="h-5 w-5" />
          {p.logout}
        </button>
      )}
    </div>
  );
}
