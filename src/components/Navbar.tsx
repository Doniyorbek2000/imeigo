"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Check,
  ChevronDown,
  Globe,
  LogIn,
  ShieldCheck,
  ShieldAlert,
  Search,
  Bell,
  Smartphone,
  Store,
  Sun,
  Moon,
  Menu,
  UserRound,
  X,
} from "lucide-react";
import { useApp } from "./AppProvider";
import { LOCALE_OPTIONS } from "@/lib/i18n";
import { BRAND_LOGO_SMALL_SRC } from "@/lib/brand-mark";
import { PLAY_STORE_URL } from "@/lib/seo";
import { LOCALIZED_PAGES, URL_LOCALES, urlLocale } from "@/lib/site-paths";

// Signed-in roles land in their own cabinet.
const CABINET_BY_ROLE: Record<string, string> = { USER: "/my-phones", PARTNER: "/partner", ADMIN: "/admin" };

// App screens that draw their own top bar (kit: back button + title), so the brand bar steps aside.
const OWN_HEADER_PATHS = ["/history", "/profile", "/settings", "/notifications", "/wallet", "/my-phones"];

export function Navbar() {
  const pathname = usePathname();
  const { locale, setLocale, t, theme, toggleTheme } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const langRef = useRef<HTMLDivElement>(null);
  const [cabinetHref, setCabinetHref] = useState<string | null>(null);
  const hasOwnHeader = OWN_HEADER_PATHS.some((p) => pathname.startsWith(p));
  // Installed app: the bar names the current screen, as in the kit; home shows the wordmark.
  const appTitles: Record<string, string> = { "/check": t.app.tabs.check, "/report": t.report.navLink };
  const appTitle = appTitles[pathname];
  const isHome = Object.values<string>(LOCALIZED_PAGES.home).includes(pathname);

  // Public nav: buyers check, installment stores go to their cabinet. Admin is reached via /admin directly.
  const navItems = [
    { href: "/", label: t.nav.home, icon: Search },
    { href: "/my-phones", label: t.myPhones.navLink, icon: Smartphone },
    { href: "/report", label: t.report.navLink, icon: ShieldAlert },
    { href: "/partner", label: t.nav.partner, icon: Store },
    { href: "/b2b", label: "B2B API", icon: ShieldCheck },
  ];

  const locales = LOCALE_OPTIONS;
  const currentLocale = locales.find((l) => l.code === locale) ?? locales[0];

  // Re-read on every navigation: sign-in and sign-out both end on another page.
  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/me", { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<{ session: { role: string } | null }>) : null))
      .then((data) => {
        if (!cancelled) setCabinetHref(data?.session ? (CABINET_BY_ROLE[data.session.role] ?? null) : null);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  // Close the mobile menu on navigation (including back/forward) and on Escape.
  useEffect(() => setMobileOpen(false), [pathname]);
  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMobileOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

  useEffect(() => {
    if (!langOpen) return;
    const onPointer = (e: PointerEvent) => {
      if (!langRef.current?.contains(e.target as Node)) setLangOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setLangOpen(false);
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [langOpen]);

  return (
    <header className={`sticky top-0 z-40 standalone:pt-[env(safe-area-inset-top)] ${hasOwnHeader ? "standalone:hidden" : ""} border-b border-slate-200/80 bg-white/95 sm:bg-white/90 sm:backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/95 sm:dark:bg-slate-950/90`}>
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 standalone:py-2 sm:px-6">
        <Link href="/" aria-label={t.brandName} className="flex min-w-0 items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={BRAND_LOGO_SMALL_SRC} alt="" width={40} height={40} className="h-10 w-10 shrink-0 object-contain standalone:h-9 standalone:w-9" />
          <div className="min-w-0">
            {/* Wordmark as in the logo: IME in ink, GO in brand blue. */}
            {appTitle && <div className="hidden truncate text-lg font-bold text-slate-950 standalone:block dark:text-white">{appTitle}</div>}
            <div aria-hidden className={`font-display text-lg font-extrabold leading-none tracking-wide text-slate-950 dark:text-white ${appTitle ? "standalone:hidden" : ""}`}>
              IME<span className="text-blue-600 dark:text-blue-400">GO</span>
            </div>
            {/* lg only: below it the bar is too narrow, from xl the nav links take the room (the container stops at 6xl). */}
            <div className="mt-1 hidden whitespace-nowrap text-[11px] text-slate-500 lg:block xl:hidden dark:text-slate-400">
              {t.brandTagline}
            </div>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav aria-label={t.nav.mainLabel} className="hidden shrink-0 items-center gap-1 xl:flex standalone:hidden">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || (item.href === "/" && isHome);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? "bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-white"
                }`}
              >
                <Icon aria-hidden className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Controls */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {/* One entry for every role: /login lets the visitor pick user, partner or installment store; once signed in it opens the cabinet. */}
          <Link
            href={cabinetHref ?? "/login"}
            aria-label={cabinetHref ? t.nav.account : t.nav.login}
            aria-current={pathname === (cabinetHref ?? "/login") ? "page" : undefined}
            className="flex h-10 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-sm font-semibold text-white transition-colors hover:bg-blue-500 standalone:hidden"
          >
            {cabinetHref ? <UserRound aria-hidden className="h-4 w-4" /> : <LogIn aria-hidden className="h-4 w-4" />}
            <span className="hidden min-[400px]:inline">{cabinetHref ? t.nav.account : t.nav.login}</span>
          </Link>
          {/* App: notifications; language and theme live on the Settings screen. */}
          <Link
            href="/notifications"
            aria-label={t.app.home.notifications}
            className="hidden h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-800 active:bg-slate-100 standalone:flex dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:active:bg-slate-800"
          >
            <Bell aria-hidden className="h-5 w-5" />
          </Link>
          <div ref={langRef} className="relative standalone:hidden">
            <button
              type="button"
              onClick={() => setLangOpen((o) => !o)}
              aria-haspopup="menu"
              aria-expanded={langOpen}
              aria-label={`${t.nav.settings}: Til / Язык / Language`}
              className="flex h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Globe aria-hidden className="h-4 w-4" />
              <span className="flex items-center gap-1.5">
                {currentLocale.label}
                <ChevronDown aria-hidden className={`hidden h-3.5 w-3.5 transition-transform min-[400px]:block ${langOpen ? "rotate-180" : ""}`} />
              </span>
            </button>
            {langOpen && (
              <div
                role="menu"
                className="absolute right-0 top-full z-50 mt-2 w-44 origin-top-right animate-fade-up overflow-hidden rounded-xl border border-slate-200 bg-white p-1 shadow-xl shadow-slate-900/10 dark:border-slate-800 dark:bg-slate-900"
              >
                {locales.map((loc) => (
                  <button
                    key={loc.code}
                    type="button"
                    role="menuitemradio"
                    aria-checked={locale === loc.code}
                    onClick={() => {
                      setLocale(loc.code);
                      setLangOpen(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm transition-colors ${
                      locale === loc.code
                        ? "bg-blue-50 font-semibold text-blue-700 dark:bg-blue-500/15 dark:text-blue-300"
                        : "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                    }`}
                  >
                    {loc.name}
                    {locale === loc.code && <Check aria-hidden className="h-4 w-4" />}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={t.nav.themeToggle}
            aria-pressed={theme === "dark"}
            // Below 400px the bar cannot fit it next to the wordmark; the mobile menu has the toggle there.
            className="hidden h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-100 min-[400px]:flex standalone:hidden dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            {theme === "dark" ? (
              <Sun aria-hidden className="h-4 w-4 text-amber-400" />
            ) : (
              <Moon aria-hidden className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((o) => !o)}
            aria-label={t.nav.menuToggle}
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav"
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-100 xl:hidden standalone:hidden dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {mobileOpen ? <X aria-hidden className="h-5 w-5" /> : <Menu aria-hidden className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu */}
      {mobileOpen && (
        <nav
          id="mobile-nav"
          aria-label={t.nav.mainLabel}
          className="animate-fade-in border-t border-slate-200 bg-white px-4 py-3 xl:hidden dark:border-slate-800 dark:bg-slate-950"
        >
          <div className="flex flex-col gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href || (item.href === "/" && isHome);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-11 items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium ${
                    active
                      ? "bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300"
                      : "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  }`}
                >
                  <Icon aria-hidden className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
            <button
              type="button"
              onClick={toggleTheme}
              aria-pressed={theme === "dark"}
              className="flex min-h-11 items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 min-[400px]:hidden dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {theme === "dark" ? <Sun aria-hidden className="h-4 w-4 text-amber-400" /> : <Moon aria-hidden className="h-4 w-4" />}
              {t.nav.themeToggle}
            </button>
          </div>
        </nav>
      )}
    </header>
  );
}

const FOOTER_LINK = "inline-flex min-h-11 items-center hover:text-teal-700 hover:underline dark:hover:text-teal-300";

export function Footer() {
  const { t, locale, setLocale } = useApp();
  const links = [
    { href: LOCALIZED_PAGES.guide[urlLocale(locale)], label: t.howToModal.title },
    { href: "/report", label: t.report.navLink },
    { href: "/found", label: t.app.home.tiles.found },
    { href: "/partner", label: t.nav.partner },
    { href: "/b2b", label: "B2B API" },
    { href: "/install", label: t.install.pageTitle },
    { href: "/privacy", label: t.footer.privacy },
  ];
  return (
    <footer className="mt-16 standalone:hidden border-t border-teal-100 bg-gradient-to-b from-white/80 to-teal-50/60 py-8 text-xs text-slate-500 dark:border-slate-800 dark:from-slate-950/70 dark:to-slate-950 dark:text-slate-400">
      {/* Two rows: brand and links on top, the legal notes under a rule, so nothing gets squeezed into a narrow column. */}
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:justify-between sm:gap-10">
          <p aria-hidden className="font-display text-base font-extrabold tracking-wide text-slate-900 dark:text-white">
            IME<span className="text-teal-600 dark:text-teal-400">GO</span>
          </p>
          <nav aria-label={t.nav.footerLabel} className="grid grid-cols-2 gap-x-6 text-sm sm:grid-cols-3 lg:gap-x-12">
            {links.map((link) => (
              <Link key={link.href} href={link.href} className={FOOTER_LINK}>
                {link.label}
              </Link>
            ))}
            <a href={PLAY_STORE_URL} className={FOOTER_LINK}>
              Google Play
            </a>
          </nav>
        </div>
        <nav aria-label="Til / Язык / Language" className="mt-4 flex flex-wrap gap-x-6 text-sm">
          {URL_LOCALES.map((loc) => (
            <Link key={loc} href={LOCALIZED_PAGES.home[loc]} hrefLang={loc} lang={loc} onClick={() => setLocale(loc)} className={FOOTER_LINK}>
              {LOCALE_OPTIONS.find((o) => o.code === loc)?.name}
            </Link>
          ))}
        </nav>
        <div className="mt-5 flex flex-col gap-2 border-t border-teal-100/80 pt-5 leading-5 md:flex-row md:items-start md:justify-between md:gap-10 dark:border-slate-800">
          <p className="max-w-2xl">{t.footer.legal}</p>
          <p className="font-medium text-slate-600 md:max-w-sm md:text-right dark:text-slate-300">{t.footer.uzimeiNote}</p>
        </div>
      </div>
    </footer>
  );
}
