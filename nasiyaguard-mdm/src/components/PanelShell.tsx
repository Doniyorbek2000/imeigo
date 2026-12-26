import { Loader2, LogOut, type LucideIcon } from "lucide-react";
import { AppHeader, BrandMark } from "@/components/ui";
import { TelegramLinkButton } from "@/components/TelegramLinkButton";

/** Teal-kit surface: white card, white edge, soft teal shadow (same as the main IMEGO app). */
const SURFACE = "rounded-[1.75rem] border border-card-edge bg-surface shadow-[0_10px_30px_-12px_rgba(13,148,136,0.25)]";

export type PanelNavItem = { href: string; label: string; icon: LucideIcon };

/**
 * Web panel layout from the kit (14. web panel): teal gradient sidebar with brand, section links and the signed-in
 * account at the bottom; white top bar with the page title and primary actions; padded canvas below.
 * Below lg the sidebar is replaced by the compact AppHeader.
 */
export function PanelShell({ caption, title, subtitle, email, nav, actions, onLogout, showTelegram = true, children }: {
  caption: string;
  title: string;
  subtitle: string;
  email: string;
  nav: PanelNavItem[];
  actions?: React.ReactNode;
  onLogout: () => void;
  /** The bot is for owners; store staff do not get the link. */
  showTelegram?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen lg:flex">
      <aside className="hidden w-64 shrink-0 flex-col justify-between gap-6 bg-gradient-to-b from-teal-600 via-teal-800 to-teal-950 p-6 text-white lg:sticky lg:top-0 lg:flex lg:h-screen">
        <div className="flex flex-col gap-6">
          <BrandMark caption={caption} />
          <nav aria-label="Panel bo'limlari" className="flex flex-col gap-1">
            {nav.map(({ href, label, icon: Icon }) => (
              <a
                key={href}
                href={href}
                className="flex min-h-11 items-center gap-3 rounded-2xl px-4 text-sm font-semibold text-white/85 transition-colors hover:bg-white/15 hover:text-white"
              >
                <Icon aria-hidden className="h-5 w-5" />
                {label}
              </a>
            ))}
          </nav>
        </div>
        <div className="flex flex-col gap-3 rounded-[1.25rem] bg-white/10 p-4 ring-1 ring-white/15">
          <p className="truncate text-sm font-semibold" title={email}>{email}</p>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-white/15 text-sm font-semibold transition-colors hover:bg-white/25"
          >
            <LogOut aria-hidden className="h-4 w-4" />
            Chiqish
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <AppHeader subtitle={caption} email={email} onLogout={onLogout} className="lg:hidden" />
        <div className="flex flex-wrap items-center justify-between gap-4 px-4 pt-5 sm:px-6 sm:pt-6">
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-ink sm:text-[1.7rem]">{title}</h1>
            <p className="mt-0.5 text-sm text-muted">{subtitle}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {showTelegram && <TelegramLinkButton />}
            {actions}
          </div>
        </div>
        <main className="flex flex-col gap-6 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}

/** Teal-kit table card: heading row with a gradient icon tile and optional action, body flush to the edges. */
export function PanelSection({ id, title, icon: Icon, action, children }: {
  id: string;
  title: React.ReactNode;
  icon: LucideIcon;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  const headingId = `${id}-title`;
  return (
    <section id={id} aria-labelledby={headingId} className={`scroll-mt-4 overflow-hidden ${SURFACE}`}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3.5 sm:px-5">
        <h2 id={headingId} className="flex items-center gap-3 font-display text-base font-extrabold text-ink sm:text-lg">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-500 to-emerald-700 text-white shadow-sm">
            <Icon aria-hidden className="h-5 w-5" />
          </span>
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Loading or empty placeholder inside a PanelSection. */
export function SectionMessage({ isLoading = false, children }: { isLoading?: boolean; children: React.ReactNode }) {
  return (
    <p className="flex items-center justify-center gap-2 px-4 py-10 text-center text-sm text-muted">
      {isLoading && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
      {children}
    </p>
  );
}

/** Table header/cell classes shared by the panel tables (kit: tinted header row, 16px cell padding). */
export const TH = "whitespace-nowrap px-4 py-2.5 text-left text-xs font-semibold tracking-wide text-muted";
export const TD = "px-4 py-3";
export const THEAD_ROW = "border-b border-line bg-surface-2";
export const TBODY = "divide-y divide-line";

export type StatTile = { label: string; value: number | undefined; tone?: string };

/** KPI row from the kit: a tinted dot, the label, then a large tabular number. */
export function StatTiles({ label, stats }: { label: string; stats: StatTile[] }) {
  return (
    <section aria-label={label}>
      <dl className={`grid grid-cols-2 gap-4 sm:grid-cols-3 ${stats.length > 5 ? "lg:grid-cols-6" : "lg:grid-cols-5"}`}>
        {stats.map((s) => (
          <div key={s.label} className={`flex flex-col gap-1 p-4 ${SURFACE}`}>
            <dt className="flex items-center gap-2 text-xs font-semibold text-muted">
              <span aria-hidden className={`h-2 w-2 rounded-full bg-current ${s.tone ?? "text-accent"}`} />
              {s.label}
            </dt>
            <dd className={`font-display text-2xl font-bold tabular-nums ${s.tone ?? "text-ink"}`}>{s.value ?? "—"}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
