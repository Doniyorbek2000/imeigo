"use client";

import Link from "next/link";
import { ArrowRight, Check, Info, Search, Smartphone, Store, type LucideIcon } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import type { Dictionary } from "@/lib/i18n";

type RoleId = Dictionary["roles"]["cards"][number]["id"];

/** Where each section signs in. A store has one account: its cabinet opens the installment (MDM) panel too. */
const ROLE_TARGETS: Record<RoleId, { href: string; external: boolean; icon: LucideIcon; tone: string }> = {
  user: { href: "/my-phones", external: false, icon: Smartphone, tone: "bg-emerald-600" },
  partner: { href: "/partner", external: false, icon: Store, tone: "bg-blue-600" },
};

export default function LoginChooserPage() {
  const { t } = useApp();
  const r = t.roles;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12">
      <header className="max-w-2xl">
        <h1 className="text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl dark:text-white">{r.pageTitle}</h1>
        <p className="mt-3 text-base leading-relaxed text-slate-600 dark:text-slate-400">{r.pageSubtitle}</p>
      </header>

      <ul className="mt-8 grid gap-4 md:grid-cols-2">
        {r.cards.map((card) => (
          <RoleCard key={card.id} card={card} loginLabel={r.loginBtn} registerLabel={r.registerBtn} />
        ))}
      </ul>

      <div className="mt-6 grid gap-3 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section aria-labelledby="roles-diff" className="flex gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          <Info aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-blue-600 dark:text-blue-400" />
          <div>
            <h2 id="roles-diff" className="text-sm font-semibold text-slate-900 dark:text-white">{r.differenceTitle}</h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{r.difference}</p>
          </div>
        </section>
        <Link
          href="/"
          className="flex min-h-11 items-center gap-3 rounded-2xl border border-dashed border-slate-300 p-4 text-sm font-medium text-slate-700 transition-colors hover:border-blue-400 hover:text-blue-700 sm:p-5 dark:border-slate-700 dark:text-slate-300 dark:hover:text-blue-300"
        >
          <Search aria-hidden className="h-5 w-5 shrink-0" />
          {r.noAccountNeeded}
        </Link>
      </div>
    </div>
  );
}

function RoleCard({ card, loginLabel, registerLabel }: {
  card: Dictionary["roles"]["cards"][number];
  loginLabel: string;
  registerLabel: string;
}) {
  const target = ROLE_TARGETS[card.id];
  const Icon = target.icon;
  const titleId = `role-${card.id}`;

  return (
    <li className="flex flex-col rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center gap-3">
        <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white ${target.tone}`}>
          <Icon aria-hidden className="h-6 w-6" />
        </span>
        <div className="min-w-0">
          <h2 id={titleId} className="text-lg font-bold leading-tight text-slate-950 dark:text-white">{card.title}</h2>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">{card.who}</p>
        </div>
      </div>

      <ul className="mt-5 flex-1 space-y-2.5">
        {card.points.map((point) => (
          <li key={point} className="flex items-start gap-2.5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            <Check aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            {point}
          </li>
        ))}
      </ul>

      <p className="mt-5 text-xs text-slate-500 dark:text-slate-400">{card.signInWith}</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <RoleLink href={target.href} external={target.external} primary label={loginLabel} sectionTitle={card.title} />
        <RoleLink href={`${target.href}?mode=register`} external={target.external} label={registerLabel} sectionTitle={card.title} />
      </div>
    </li>
  );
}

function RoleLink({ href, external, primary = false, label, sectionTitle }: {
  href: string;
  external: boolean;
  primary?: boolean;
  label: string;
  sectionTitle: string;
}) {
  const className = `inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-semibold transition-colors ${
    primary
      ? "bg-blue-600 text-white hover:bg-blue-500"
      : "border border-slate-200 text-slate-800 hover:border-blue-400 hover:text-blue-700 dark:border-slate-700 dark:text-slate-200 dark:hover:text-blue-300"
  }`;
  const content = (
    <>
      {label}
      {primary && <ArrowRight aria-hidden className="h-4 w-4" />}
      <span className="sr-only">: {sectionTitle}</span>
    </>
  );
  return external ? (
    <a href={href} className={className}>{content}</a>
  ) : (
    <Link href={href} className={className}>{content}</Link>
  );
}
