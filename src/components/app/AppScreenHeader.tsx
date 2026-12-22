"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useApp } from "../AppProvider";

type Props = {
  title: string;
  backHref?: string;
  /** Instead of backHref, when "back" is a state of the same page. */
  onBack?: () => void;
  trailing?: React.ReactNode;
  /** Show the back button only in the installed app, where the screen is a sub-screen; on the site it is a top-level page. */
  backInAppOnly?: boolean;
};

const BACK =
  "absolute left-0 h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-900 transition-colors active:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-white dark:active:bg-slate-800";

/** Kit sub-screen header: round back button, centred title, optional trailing slot. */
export function AppScreenHeader({ title, backHref, onBack, trailing, backInAppOnly = false }: Props) {
  const { t } = useApp();
  const back = `${BACK} ${backInAppOnly ? "hidden standalone:flex" : "flex"}`;
  return (
    <header className="relative flex min-h-12 items-center justify-center">
      {backHref && (
        <Link href={backHref} aria-label={t.app.back} className={back}>
          <ArrowLeft aria-hidden className="h-5 w-5" />
        </Link>
      )}
      {onBack && (
        <button type="button" onClick={onBack} aria-label={t.app.back} className={back}>
          <ArrowLeft aria-hidden className="h-5 w-5" />
        </button>
      )}
      <h1 className="px-14 text-center text-lg font-bold text-slate-900 sm:font-display sm:text-[1.7rem] sm:font-extrabold sm:leading-tight dark:text-white">{title}</h1>
      {trailing && <div className="absolute right-0">{trailing}</div>}
    </header>
  );
}
