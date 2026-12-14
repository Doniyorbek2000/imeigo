"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  HandHeart,
  PlusCircle,
  ShieldAlert,
  ShieldCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { BannerView } from "@/lib/banners";
import { useApp } from "../AppProvider";
import { useRecentChecks } from "../RecentChecks";
import { isStandalone } from "../install/useInstallPrompt";
import { BannerCarousel } from "./BannerCarousel";
import { CheckRow } from "./CheckRow";

type Tile = {
  href: string;
  label: string;
  icon: LucideIcon;
  surface: string;
  badge: string;
  text: string;
};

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
      icon: PlusCircle,
      surface: "bg-emerald-100 dark:bg-emerald-500/15",
      badge: "bg-emerald-700",
      text: "text-emerald-900 dark:text-emerald-200",
    },
    {
      href: "/my-phones?for=other",
      label: a.tiles.registerOther,
      icon: Users,
      surface: "bg-sky-100 dark:bg-sky-500/15",
      badge: "bg-sky-600",
      text: "text-sky-900 dark:text-sky-200",
    },
    {
      href: "/report",
      label: a.tiles.lost,
      icon: ShieldAlert,
      surface: "bg-amber-100 dark:bg-amber-500/15",
      badge: "bg-amber-700",
      text: "text-amber-900 dark:text-amber-200",
    },
    {
      href: "/found",
      label: a.tiles.found,
      icon: HandHeart,
      surface: "bg-violet-100 dark:bg-violet-500/15",
      badge: "bg-violet-600",
      text: "text-violet-900 dark:text-violet-200",
    },
  ];

  return (
    <div className="mx-auto max-w-md space-y-5 px-4 pb-6 pt-4">
      {banners.length > 0 ? (
        <BannerCarousel banners={banners} label={a.adsLabel} />
      ) : (
        <section className="relative overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-blue-700 to-blue-900 p-5 text-white shadow-lg">
          <ShieldCheck
            aria-hidden
            className="pointer-events-none absolute -right-6 -top-4 h-40 w-40 text-white/10"
            strokeWidth={1.2}
          />
          {/* Rendered on the website too (hidden there), so it is not an <h1>: the site's h1 stays unique. */}
          <p
            role="heading"
            aria-level={1}
            className="relative max-w-[15rem] text-balance text-xl font-bold leading-snug text-white"
          >
            {a.heroTitle}
          </p>
          <Link
            href="/check"
            className="relative mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-bold text-blue-900 transition-transform active:scale-95"
          >
            {a.heroCta}
            <ArrowRight aria-hidden className="h-4 w-4" />
          </Link>
        </section>
      )}

      <nav aria-label={t.nav.mainLabel}>
        <ul className="grid grid-cols-2 gap-3">
          {tiles.map(({ href, label, icon: Icon, surface, badge, text }) => (
            <li key={href}>
              <Link
                href={href}
                className={`flex min-h-32 h-full flex-col justify-between gap-2 rounded-3xl p-4 transition-transform active:scale-[0.97] ${surface}`}
              >
                <span
                  aria-hidden
                  className={`flex h-11 w-11 items-center justify-center rounded-xl text-white ${badge}`}
                >
                  <Icon className="h-5 w-5" />
                </span>
                <span className={`text-[15px] font-bold leading-tight ${text}`}>
                  {label}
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
            className="text-base font-bold text-slate-900 dark:text-white"
          >
            {a.recentTitle}
          </h2>
          {recent.length > 0 && (
            <Link
              href="/history"
              className="inline-flex min-h-11 items-center gap-1 text-sm font-bold text-blue-700 dark:text-blue-300"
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
