import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

/** Shared admin building blocks (kit screens 11 / 27 / 28): hairline section cards, soft chips, flat buttons. */

type ChipTone = "amber" | "rose" | "emerald" | "slate";

const CHIP_TONE: Record<ChipTone, string> = {
  amber: "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300",
  rose: "bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300",
  emerald: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300",
  slate: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
};

export function AdminChip({ tone, children }: { tone: ChipTone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums ${CHIP_TONE[tone]}`}
    >
      {children}
    </span>
  );
}

type SectionProps = {
  id: string;
  title: ReactNode;
  icon?: LucideIcon;
  iconClassName?: string;
  chip?: ReactNode;
  children: ReactNode;
};

export function AdminSection({ id, title, icon: Icon, iconClassName = "text-blue-600 dark:text-blue-400", chip, children }: SectionProps) {
  return (
    <section
      aria-labelledby={id}
      className="mt-4 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:mt-6 sm:p-6 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id={id} className="flex min-w-0 items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
          {Icon && <Icon aria-hidden className={`h-4 w-4 shrink-0 ${iconClassName}`} />}
          {title}
        </h2>
        {chip}
      </div>
      {children}
    </section>
  );
}

/** Queue row on the tonal "surface-container" layer inside a section card. */
export const ADMIN_ITEM = "rounded-xl bg-slate-50 p-3 transition-opacity sm:p-4 dark:bg-slate-800";

const BTN =
  "inline-flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-4 text-xs font-semibold transition-colors duration-150 disabled:cursor-wait disabled:opacity-70";

export const BTN_PRIMARY = `${BTN} bg-blue-600 text-white hover:bg-blue-700`;
export const BTN_DANGER_SOFT = `${BTN} bg-rose-100 text-rose-800 hover:bg-rose-200 dark:bg-rose-500/20 dark:text-rose-200 dark:hover:bg-rose-500/30`;
export const BTN_NEUTRAL_SOFT = `${BTN} bg-slate-100 text-slate-900 hover:bg-slate-200 dark:bg-slate-700 dark:text-slate-100 dark:hover:bg-slate-600`;
