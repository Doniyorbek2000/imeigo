"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { History, House, Search, UserRound, type LucideIcon } from "lucide-react";
import { translatedPath } from "@/lib/site-paths";
import { useApp } from "./AppProvider";

/** Fired on window to open the camera scanner on the check screen without a reload. */
export const OPEN_SCANNER_EVENT = "imei:open-scanner";

type Tab = { href: string; label: string; icon: LucideIcon; active: boolean; onClick?: (e: React.MouseEvent) => void };

// Sub-screens reached from a tab keep that tab lit.
const PROFILE_PATHS = ["/profile", "/settings", "/my-phones", "/login", "/privacy"];

/**
 * Native-style bottom tab bar, shown only when the site runs as an installed app
 * (display-mode: standalone). In a browser tab the regular header nav is used instead.
 */
export function AppTabBar() {
  const pathname = usePathname();
  const { t } = useApp();

  // A second tap on "Check" while already there opens the camera, like a native scan tab.
  const rescan = (e: React.MouseEvent) => {
    if (pathname !== "/check") return;
    e.preventDefault();
    window.dispatchEvent(new Event(OPEN_SCANNER_EVENT));
  };

  const tabs: Tab[] = [
    { href: "/", label: t.app.tabs.home, icon: House, active: translatedPath(pathname, "uz") === "/" },
    { href: "/check", label: t.app.tabs.check, icon: Search, active: pathname === "/check" || pathname.startsWith("/report"), onClick: rescan },
    { href: "/history", label: t.app.tabs.history, icon: History, active: pathname.startsWith("/history") },
    { href: "/profile", label: t.app.tabs.profile, icon: UserRound, active: PROFILE_PATHS.some((p) => pathname.startsWith(p)) },
  ];

  return (
    <nav
      aria-label={t.nav.mainLabel}
      className="fixed inset-x-0 bottom-0 z-40 hidden border-t border-slate-200/80 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md select-none standalone:block dark:border-slate-800 dark:bg-slate-950/95"
    >
      <ul className="mx-auto grid max-w-md grid-cols-4">
        {tabs.map(({ href, label, icon: Icon, active, onClick }) => (
          <li key={href}>
            <Link
              href={href}
              onClick={onClick}
              aria-current={active ? "page" : undefined}
              className={`group flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${
                active ? "text-blue-700 dark:text-blue-300" : "text-slate-500 active:text-slate-900 dark:text-slate-400 dark:active:text-white"
              }`}
            >
              <span
                className={`flex h-8 w-14 items-center justify-center rounded-full transition-all duration-200 group-active:scale-90 ${
                  active ? "bg-blue-100 dark:bg-blue-500/20" : ""
                }`}
              >
                <Icon aria-hidden className="h-[22px] w-[22px]" strokeWidth={active ? 2.4 : 2} />
              </span>
              <span className="max-w-full truncate px-1">{label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
