import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { CARD, CTA, TILE, TONE } from "@/components/owner/styles";

/** Shared admin building blocks in the teal kit: white section cards, gradient icon tiles, soft chips, CTA buttons. */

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
  /** Gradient of the icon tile. */
  tone?: keyof typeof TONE;
  chip?: ReactNode;
  children: ReactNode;
};

export function AdminSection({ id, title, icon: Icon, tone = "teal", chip, children }: SectionProps) {
  return (
    <section aria-labelledby={id} className={`mt-4 flex flex-col gap-4 p-4 sm:mt-6 sm:p-6 ${CARD}`}>
      <div className="flex items-center justify-between gap-3">
        <h2 id={id} className="flex min-w-0 items-center gap-3 font-display text-base font-extrabold text-slate-900 sm:text-lg dark:text-white">
          {Icon && (
            <span className={`${TILE} h-10 w-10 ${TONE[tone]}`}>
              <Icon aria-hidden className="h-5 w-5" />
            </span>
          )}
          {title}
        </h2>
        {chip}
      </div>
      {children}
    </section>
  );
}

/** Queue row on the tinted layer inside a section card. */
export const ADMIN_ITEM = "rounded-2xl bg-slate-50 p-3 transition-opacity sm:p-4 dark:bg-slate-800";

const BTN =
  "inline-flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl px-4 text-xs font-bold transition duration-150 disabled:cursor-wait disabled:opacity-70";

export const BTN_PRIMARY = `${BTN} ${CTA} hover:brightness-105`;
export const BTN_DANGER_SOFT = `${BTN} bg-rose-100 text-rose-800 hover:bg-rose-200 dark:bg-rose-500/20 dark:text-rose-200 dark:hover:bg-rose-500/30`;
export const BTN_NEUTRAL_SOFT = `${BTN} bg-teal-50 text-teal-800 hover:bg-teal-100 dark:bg-slate-700 dark:text-slate-100 dark:hover:bg-slate-600`;
