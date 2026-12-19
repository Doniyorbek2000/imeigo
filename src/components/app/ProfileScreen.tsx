"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Wallet,
  ChevronRight,
  Headphones,
  History,
  LayoutDashboard,
  Loader2,
  LogIn,
  LogOut,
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
import { AppScreenHeader } from "./AppScreenHeader";

type Session = { name: string; email: string; role: "USER" | "PARTNER" | "ADMIN" } | null;
type MenuItem = { href: string; label: string; icon: LucideIcon; external?: boolean; plain?: boolean };

/** Kit screen _2: account card with counters, then the account menu. Guests get a sign-in card. */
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
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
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
          { href: "/partner", label: p.partnerPanel, icon: Store },
          // One store account: this signs the store into the MDM panel (a separate app under /mdm, full page load).
          { href: "/api/auth/mdm-sso", label: p.installmentPanel, icon: LockKeyhole, plain: true },
        ]
      : session?.role === "ADMIN"
        ? [{ href: "/admin", label: p.adminPanel, icon: LayoutDashboard }]
        : [{ href: "/my-phones", label: p.myPhones, icon: Smartphone }];
  const menu: MenuItem[] = [
    ...roleItems,
    // The wallet sits on the account card with its balance; the menu keeps it only until the balance loads.
    ...(session && session.role !== "ADMIN" && balance === null ? [{ href: "/wallet", label: p.wallet, icon: Wallet }] : []),
    { href: "/history", label: p.history, icon: History },
    { href: TELEGRAM_BOT_URL, label: p.support, icon: Headphones, external: true },
    { href: "/settings", label: p.settings, icon: Settings },
    { href: "/privacy", label: p.privacy, icon: ShieldCheck },
  ];
  const openReports = phones.filter((ph) => ph.reportState === "PENDING" || ph.reportState === "PUBLISHED").length;

  return (
    <div className="mx-auto max-w-md space-y-4 px-4 py-4 standalone:pt-[calc(env(safe-area-inset-top)+1rem)] sm:py-8">
      <AppScreenHeader title={p.title} />

      {session === undefined ? (
        <div role="status" aria-busy="true" className="flex h-40 items-center justify-center rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <Loader2 aria-hidden className="h-6 w-6 animate-spin text-blue-700" />
        </div>
      ) : session ? (
        <section className="rounded-3xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-3">
            <span aria-hidden className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xl font-bold text-blue-800 dark:bg-blue-500/20 dark:text-blue-200">
              {session.name.trim().charAt(0).toUpperCase() || <UserRound className="h-6 w-6" />}
            </span>
            <div className="min-w-0">
              <p className="truncate text-base font-bold text-slate-900 dark:text-white">{session.name}</p>
              <p className="truncate text-sm text-slate-600 dark:text-slate-400">{displayLogin(session.email)}</p>
            </div>
          </div>
          {/* Each counter opens the screen it counts: saved phones (and their reports) or the check history. */}
          <div className="mt-4 grid grid-cols-3 divide-x divide-slate-200 border-t border-slate-200 pt-3 text-center dark:divide-slate-800 dark:border-slate-800">
            {[
              { label: p.statPhones, value: phones.length, href: session.role === "ADMIN" ? "/admin" : "/my-phones" },
              { label: p.statChecks, value: checks.length, href: "/history" },
              { label: p.statReports, value: openReports, href: session.role === "ADMIN" ? "/admin" : "/my-phones" },
            ].map((s) => (
              <Link
                key={s.label}
                href={s.href}
                className="flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl transition-colors active:bg-slate-100 dark:active:bg-slate-800"
              >
                <span className="text-lg font-bold text-slate-900 dark:text-white">{s.value}</span>
                <span className="text-xs text-slate-600 dark:text-slate-400">{s.label}</span>
              </Link>
            ))}
          </div>
          {balance !== null && (
            <Link
              href="/wallet"
              className="mt-3 flex min-h-12 items-center gap-3 rounded-2xl bg-blue-50 px-4 native-ios:hidden transition-colors active:bg-blue-100 dark:bg-blue-500/10 dark:active:bg-blue-500/20"
            >
              <Wallet aria-hidden className="h-5 w-5 shrink-0 text-blue-700 dark:text-blue-300" />
              <span className="flex-1 text-sm font-semibold text-slate-900 dark:text-white">{p.wallet}</span>
              <span className="text-base font-bold tabular-nums text-slate-900 dark:text-white">
                {p.walletAmount.replace("{amount}", balance.toLocaleString("ru-RU"))}
              </span>
              <ChevronRight aria-hidden className="h-4 w-4 text-slate-400" />
            </Link>
          )}
        </section>
      ) : (
        <section className="rounded-3xl bg-gradient-to-br from-blue-700 to-blue-900 p-5 text-white">
          <h2 className="text-lg font-bold text-white">{p.guestTitle}</h2>
          <p className="mt-1 text-sm text-blue-100">{p.guestText}</p>
          <Link href="/login" className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-bold text-blue-900 active:scale-95">
            <LogIn aria-hidden className="h-4 w-4" />
            {p.loginBtn}
          </Link>
        </section>
      )}

      <nav aria-label={p.title} className="overflow-hidden rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <ul className="divide-y divide-slate-200 dark:divide-slate-800">
          {menu.map(({ href, label, icon: Icon, external, plain }) => {
            const inner = (
              <>
                <Icon aria-hidden className="h-5 w-5 shrink-0 text-blue-700 dark:text-blue-300" />
                <span className="flex-1 text-sm font-semibold text-slate-900 dark:text-white">{label}</span>
                <ChevronRight aria-hidden className="h-4 w-4 text-slate-400" />
              </>
            );
            const cls = "flex min-h-14 items-center gap-3 px-4 transition-colors active:bg-slate-50 dark:active:bg-slate-800";
            return (
              <li key={href} className={href === "/wallet" ? "native-ios:hidden" : undefined}>
                {external || plain ? (
                  <a href={href} className={cls} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
                    {inner}
                  </a>
                ) : (
                  <Link href={href} className={cls}>
                    {inner}
                  </Link>
                )}
              </li>
            );
          })}
          {session && (
            <li>
              <button
                type="button"
                onClick={connectTelegram}
                disabled={telegramState === "busy"}
                className="flex min-h-14 w-full items-center gap-3 px-4 text-left transition-colors active:bg-slate-50 disabled:opacity-60 dark:active:bg-slate-800"
              >
                {telegramState === "busy" ? (
                  <Loader2 aria-hidden className="h-5 w-5 animate-spin text-blue-700 dark:text-blue-300" />
                ) : (
                  <Send aria-hidden className="h-5 w-5 text-blue-700 dark:text-blue-300" />
                )}
                <span className="flex-1">
                  <span className="block text-sm font-semibold text-slate-900 dark:text-white">{p.telegram}</span>
                  {telegramState === "error" && (
                    <span role="alert" className="block text-xs text-rose-700 dark:text-rose-400">
                      {p.telegramError}
                    </span>
                  )}
                </span>
                <ChevronRight aria-hidden className="h-4 w-4 text-slate-400" />
              </button>
            </li>
          )}
          {session && (
            <li>
              <button
                type="button"
                onClick={logout}
                className="flex min-h-14 w-full items-center gap-3 px-4 text-left text-sm font-semibold text-rose-700 transition-colors active:bg-rose-50 dark:text-rose-400 dark:active:bg-rose-500/10"
              >
                <LogOut aria-hidden className="h-5 w-5" />
                {p.logout}
              </button>
            </li>
          )}
        </ul>
      </nav>
    </div>
  );
}
