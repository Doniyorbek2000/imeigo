import { Loader2, LogOut, type LucideIcon } from "lucide-react";
import { AppHeader, BrandMark } from "@/components/ui";
import { TelegramLinkButton } from "@/components/TelegramLinkButton";

export type PanelNavItem = { href: string; label: string; icon: LucideIcon };

/**
 * Web panel layout from the kit (14. web panel): navy sidebar with brand, section links and the signed-in
 * account at the bottom; white top bar with the page title and primary actions; padded canvas below.
 * Below lg the sidebar is replaced by the compact AppHeader.
 */
export function PanelShell({ caption, title, subtitle, email, nav, actions, onLogout, children }: {
  caption: string;
  title: string;
  subtitle: string;
  email: string;
  nav: PanelNavItem[];
  actions?: React.ReactNode;
  onLogout: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen lg:flex">
      <aside className="hidden w-64 shrink-0 flex-col justify-between gap-6 bg-navy p-6 text-white lg:sticky lg:top-0 lg:flex lg:h-screen">
        <div className="flex flex-col gap-6">
          <BrandMark caption={caption} />
          <nav aria-label="Panel bo'limlari" className="flex flex-col gap-1">
            {nav.map(({ href, label, icon: Icon }) => (
              <a
                key={href}
                href={href}
                className="flex min-h-11 items-center gap-3 rounded-xl px-4 text-sm font-semibold text-white/80 transition-colors hover:bg-white/10 hover:text-white"
              >
                <Icon aria-hidden className="h-5 w-5" />
                {label}
              </a>
            ))}
          </nav>
        </div>
        <div className="flex flex-col gap-3 rounded-2xl bg-white/10 p-4">
          <p className="truncate text-sm font-semibold" title={email}>{email}</p>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-white/10 text-sm font-semibold transition-colors hover:bg-white/20"
          >
            <LogOut aria-hidden className="h-4 w-4" />
            Chiqish
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <AppHeader subtitle={caption} email={email} onLogout={onLogout} className="lg:hidden" />
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line bg-surface px-4 py-4 sm:px-6">
          <div className="min-w-0">
            <h1 className="text-xl font-bold tracking-tight text-ink">{title}</h1>
            <p className="text-xs text-muted">{subtitle}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <TelegramLinkButton />
            {actions}
          </div>
        </div>
        <main className="flex flex-col gap-6 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}

/** White table card: heading row with icon and optional action, body flush to the edges. */
export function PanelSection({ id, title, icon: Icon, action, children }: {
  id: string;
  title: React.ReactNode;
  icon: LucideIcon;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  const headingId = `${id}-title`;
  return (
    <section id={id} aria-labelledby={headingId} className="scroll-mt-4 overflow-hidden rounded-2xl border border-line bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
        <h2 id={headingId} className="flex items-center gap-2 text-lg font-semibold text-ink">
          <Icon aria-hidden className="h-5 w-5 text-accent-ink" />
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

/** KPI row from the kit: label, then a large tabular number. */
export function StatTiles({ label, stats }: { label: string; stats: StatTile[] }) {
  return (
    <section aria-label={label}>
      <dl className={`grid grid-cols-2 gap-4 sm:grid-cols-3 ${stats.length > 5 ? "lg:grid-cols-6" : "lg:grid-cols-5"}`}>
        {stats.map((s) => (
          <div key={s.label} className="flex flex-col gap-1 rounded-2xl border border-line bg-surface p-4">
            <dt className="text-xs text-muted">{s.label}</dt>
            <dd className={`font-display text-2xl font-bold tabular-nums ${s.tone ?? "text-ink"}`}>{s.value ?? "—"}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
