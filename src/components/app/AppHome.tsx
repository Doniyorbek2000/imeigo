"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BarChart3,
  ChevronRight,
  LockKeyhole,
  PlusCircle,
  Search,
  ShieldCheck,
  Smartphone,
  Tag,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { BannerView } from "@/lib/banners";
import { useApp } from "../AppProvider";
import { useRecentChecks } from "../RecentChecks";
import { isStandalone } from "../install/useInstallPrompt";
import { BannerCarousel } from "./BannerCarousel";
import { CheckRow } from "./CheckRow";
import { ShieldBadge } from "./ShieldBadge";

type Tile = {
  href: string;
  label: string;
  hint: string;
  icon: LucideIcon;
  /** Big faded icon in the tile's corner. */
  ghost: LucideIcon;
  surface: string;
  badge: string;
  ghostColor: string;
};

/** Phone silhouette behind the hero shield. */
function HeroPhone({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 90 150" aria-hidden className={className}>
      <defs>
        <linearGradient id="hp-body" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#99f6e4" />
          <stop offset="1" stopColor="#115e59" />
        </linearGradient>
        <linearGradient id="hp-screen" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#0f766e" />
          <stop offset="0.5" stopColor="#134e4a" />
          <stop offset="1" stopColor="#2dd4bf" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="86" height="146" rx="16" fill="url(#hp-body)" />
      <rect x="7" y="7" width="76" height="136" rx="12" fill="url(#hp-screen)" />
      <rect x="12" y="14" width="30" height="30" rx="9" fill="#042f2e" fillOpacity="0.55" />
      <circle cx="21" cy="23" r="5" fill="#0b1f1e" stroke="#5eead4" strokeOpacity="0.5" />
      <circle cx="33" cy="23" r="5" fill="#0b1f1e" stroke="#5eead4" strokeOpacity="0.5" />
      <circle cx="21" cy="35" r="5" fill="#0b1f1e" stroke="#5eead4" strokeOpacity="0.5" />
      <path d="M7 100c25-20 50-10 76-40v71a12 12 0 0 1-12 12H19a12 12 0 0 1-12-12Z" fill="#5eead4" fillOpacity="0.18" />
    </svg>
  );
}

const RECENT_ON_HOME = 3;

/**
 * Installed-app home (kit uzimei_1): admin ads (or the default hero when there are none), four action tiles, recent checks.
 * Rendered on "/" next to the website checker; CSS shows exactly one of them. Checking lives in the bottom "Tekshirish" tab.
 */
export function AppHome({ banners }: { banners: BannerView[] }) {
  const { t } = useApp();
  const router = useRouter();
  const recent = useRecentChecks().slice(0, RECENT_ON_HOME);
  const a = t.app.home;

  // Old links (/?imei=..., /?scan=1, Telegram buttons) now belong to the check tab inside the app.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (isStandalone() && (params.has("imei") || params.has("scan")))
      router.replace(`/check${window.location.search}`);
  }, [router]);

  // Order requested by the owner: own phone, someone else's phone, lost, found.
  const tiles: Tile[] = [
    {
      href: "/my-phones",
      label: a.tiles.register,
      hint: a.tileHints.register,
      icon: PlusCircle,
      ghost: Smartphone,
      surface: "border-emerald-200/70 bg-gradient-to-br from-emerald-50 to-emerald-100 dark:border-emerald-500/20 dark:from-emerald-500/10 dark:to-emerald-500/20",
      badge: "bg-gradient-to-br from-emerald-500 to-green-700",
      ghostColor: "text-emerald-500/25",
    },
    {
      href: "/my-phones?for=other",
      label: a.tiles.registerOther,
      hint: a.tileHints.registerOther,
      icon: Users,
      ghost: Users,
      surface: "border-sky-200/70 bg-gradient-to-br from-sky-50 to-sky-100 dark:border-sky-500/20 dark:from-sky-500/10 dark:to-sky-500/20",
      badge: "bg-gradient-to-br from-sky-500 to-indigo-600",
      ghostColor: "text-sky-500/25",
    },
    {
      href: "/lost",
      label: a.tiles.lost,
      hint: a.tileHints.lost,
      icon: ShieldCheck,
      ghost: LockKeyhole,
      surface: "border-amber-200/70 bg-gradient-to-br from-amber-50 to-orange-100 dark:border-amber-500/20 dark:from-amber-500/10 dark:to-orange-500/20",
      badge: "bg-gradient-to-br from-amber-400 to-orange-600",
      ghostColor: "text-amber-500/25",
    },
    {
      href: "/found",
      label: a.tiles.found,
      hint: a.tileHints.found,
      icon: Tag,
      ghost: Search,
      surface: "border-violet-200/70 bg-gradient-to-br from-violet-50 to-violet-100 dark:border-violet-500/20 dark:from-violet-500/10 dark:to-violet-500/20",
      badge: "bg-gradient-to-br from-violet-500 to-purple-700",
      ghostColor: "text-violet-500/25",
    },
  ];

  return (
    <div className="mx-auto max-w-md space-y-5 px-4 pb-6 pt-4">
      {banners.length > 0 ? (
        <BannerCarousel banners={banners} label={a.adsLabel} />
      ) : (
        // The whole hero opens the check tab.
        <Link
          href="/check"
          className="relative flex min-h-44 items-center overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-teal-600 via-teal-700 to-teal-900 p-4 pl-[42%] text-white shadow-[0_16px_36px_-14px_rgba(15,118,110,0.7)] transition-transform active:scale-[0.98]"
        >
          <span aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(55%_70%_at_25%_45%,rgba(94,234,212,0.45),transparent_70%)]" />
          <HeroPhone className="pointer-events-none absolute -bottom-6 left-3 h-44 w-auto -rotate-12 drop-shadow-[0_10px_16px_rgba(4,47,46,0.6)]" />
          <ShieldBadge className="pointer-events-none absolute bottom-3 left-[14%] h-28 w-28 drop-shadow-[0_6px_14px_rgba(4,47,46,0.55)]" />
          <span className="relative min-w-0">
            <span aria-hidden className="block font-display text-4xl font-black leading-none tracking-tight text-white">
              IME<span className="text-teal-300">GO</span>
            </span>
            {/* Rendered on the website too (hidden there), so it is not an <h1>: the site's h1 stays unique. */}
            <span role="heading" aria-level={1} className="mt-2 block text-balance text-[15px] font-semibold leading-snug text-white">
              {a.heroTitle}
            </span>
            <span className="mt-3 flex flex-wrap gap-1.5">
              {a.heroChips.map((chip) => (
                <span key={chip} className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs font-bold text-slate-900 shadow-sm">
                  <ShieldCheck aria-hidden className="h-3.5 w-3.5 text-teal-600" />
                  {chip}
                </span>
              ))}
            </span>
          </span>
        </Link>
      )}

      <nav aria-label={t.nav.mainLabel}>
        <ul className="grid grid-cols-2 gap-3">
          {tiles.map(({ href, label, hint, icon: Icon, ghost: Ghost, surface, badge, ghostColor }) => (
            <li key={href}>
              <Link
                href={href}
                className={`relative flex h-full min-h-40 flex-col gap-2 overflow-hidden rounded-[1.5rem] border p-3 shadow-[0_8px_24px_-14px_rgba(15,23,42,0.25)] transition-transform active:scale-[0.97] min-[400px]:flex-row min-[400px]:gap-2.5 ${surface}`}
              >
                <Ghost aria-hidden className={`pointer-events-none absolute -bottom-3 -left-2 h-16 w-16 ${ghostColor}`} strokeWidth={1.6} />
                <span aria-hidden className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-md ${badge}`}>
                  <Icon className="h-5 w-5" />
                </span>
                <span className="relative min-w-0 flex-1 pr-7">
                  <span className="block text-[15px] font-bold leading-tight text-slate-900 dark:text-white">{label}</span>
                  <span className="mt-1.5 block text-xs leading-snug text-slate-600 dark:text-slate-300">{hint}</span>
                </span>
                <span aria-hidden className="absolute right-2.5 top-3 flex h-7 w-7 items-center justify-center rounded-full bg-white/70 text-slate-800 dark:bg-white/10 dark:text-slate-200">
                  <ChevronRight className="h-4 w-4" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <section aria-labelledby="home-recent" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2
            id="home-recent"
            className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white"
          >
            <BarChart3 aria-hidden className="h-5 w-5 text-teal-600 dark:text-teal-400" />
            {a.recentTitle}
          </h2>
          {recent.length > 0 && (
            <Link
              href="/history"
              className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-teal-700 dark:text-teal-300"
            >
              {a.seeAll}
              <ArrowRight aria-hidden className="h-4 w-4" />
            </Link>
          )}
        </div>
        {recent.length > 0 ? (
          <ul className="space-y-2.5">
            {recent.map((c) => (
              <li key={c.imei}>
                <CheckRow check={c} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-6 text-center text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
            {a.recentEmpty}
          </p>
        )}
      </section>
    </div>
  );
}
