"use client";

import React from "react";
import Link from "next/link";
import {
  Store,
  Smartphone,
  ShieldCheck,
  ListChecks,
  Search,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  BadgeCheck,
  Scale,
  ChevronDown,
  Clock,
  SearchX,
} from "lucide-react";
import { useApp } from "./AppProvider";

// Kit quick-action tiles: each card gets its own tinted 40px icon square.
const FEATURES = [
  { Icon: Store, tile: "bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300" },
  { Icon: Smartphone, tile: "bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100" },
  { Icon: ShieldCheck, tile: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300" },
  { Icon: ListChecks, tile: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300" },
];

// Same order as t.home.verdicts: clean, installment, overdue, danger, paid off, not found. Same pills as ImeiResultView.
const VERDICT_STYLES = [
  { Icon: CheckCircle2, pill: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300" },
  { Icon: AlertTriangle, pill: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300" },
  { Icon: Clock, pill: "bg-amber-200 text-amber-900 dark:bg-amber-500/25 dark:text-amber-200" },
  { Icon: ShieldAlert, pill: "bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300" },
  { Icon: BadgeCheck, pill: "bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300" },
  { Icon: SearchX, pill: "bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-200" },
];

const SECTION_HEADING = "text-lg font-semibold tracking-tight text-slate-900 sm:text-xl dark:text-white";
const CARD = "rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900";

/** Explainer sections shown on the home page before the buyer runs a check. */
export function HomeSections() {
  const { t } = useApp();

  return (
    <div className="mt-6 space-y-10">
      <section aria-labelledby="features-heading">
        <h2 id="features-heading" className={SECTION_HEADING}>
          {t.home.featuresHeading}
        </h2>
        <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3 lg:grid-cols-4">
          {t.home.features.map((f, i) => {
            const { Icon, tile } = FEATURES[i] ?? FEATURES[0];
            return (
              <li key={f.title} className={`${CARD} transition-colors hover:border-blue-300 dark:hover:border-blue-500/50`}>
                <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${tile}`}>
                  <Icon aria-hidden="true" className="h-5 w-5" />
                </div>
                <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-white">{f.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{f.desc}</p>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="verdict-heading">
        <h2 id="verdict-heading" className={SECTION_HEADING}>
          {t.home.verdictHeading}
        </h2>
        <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3 lg:grid-cols-3">
          {t.home.verdicts.map((v, i) => {
            const s = VERDICT_STYLES[i] ?? VERDICT_STYLES[0];
            return (
              <li key={v.title} className={CARD}>
                <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${s.pill}`}>
                  <s.Icon aria-hidden="true" className="h-4 w-4" />
                  {v.title}
                </span>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{v.desc}</p>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="roles-heading">
        <h2 id="roles-heading" className={SECTION_HEADING}>
          {t.home.rolesHeading}
        </h2>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <div className={CARD}>
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100">
                <Search aria-hidden="true" className="h-5 w-5" />
              </span>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">{t.home.buyerRole.title}</h3>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{t.home.buyerRole.desc}</p>
            <Link
              href="/report"
              className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-rose-700 underline decoration-rose-500/40 underline-offset-4 transition-colors hover:text-rose-800 hover:decoration-rose-600 dark:text-rose-400 dark:hover:text-rose-300"
            >
              <ShieldAlert aria-hidden="true" className="h-4 w-4 shrink-0" />
              {t.report.homeCta}
            </Link>
          </div>
          <div className="rounded-2xl bg-blue-950 p-4 text-white sm:p-5 dark:bg-slate-800">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white">
                <Store aria-hidden="true" className="h-5 w-5" />
              </span>
              <h3 className="text-base font-semibold text-white">{t.home.storeRole.title}</h3>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-slate-200">{t.home.storeRole.desc}</p>
            <Link
              href="/login"
              className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-500 focus-visible:outline-white"
            >
              {t.home.storeRole.cta}
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      <section aria-labelledby="how-heading">
        <h2 id="how-heading" className={SECTION_HEADING}>
          {t.home.howHeading}
        </h2>
        <ol className="mt-3 grid gap-2 sm:gap-3 md:grid-cols-3">
          {t.howItWorks.map((step, i) => (
            <li key={step.title} className={CARD}>
              <div className="flex items-center gap-2.5 text-base font-semibold text-slate-900 dark:text-white">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-blue-600 font-mono text-sm text-white">
                  {i + 1}
                </span>
                {step.title}
              </div>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{step.desc}</p>
            </li>
          ))}
        </ol>
        <div className="mt-3 flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
          <Scale aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" />
          <p>
            <span className="font-semibold text-slate-900 dark:text-white">{t.hero.disclaimerTitle}: </span>
            {t.hero.disclaimerText}
          </p>
        </div>
      </section>

      <section aria-labelledby="faq-heading" className="mx-auto max-w-3xl">
        <h2 id="faq-heading" className={SECTION_HEADING}>
          {t.home.faqHeading}
        </h2>
        <div className="mt-3 divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
          {t.home.faq.map((item) => (
            <details key={item.q} className="group px-4 sm:px-5">
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 py-3 text-sm font-semibold text-slate-900 dark:text-white [&::-webkit-details-marker]:hidden">
                {item.q}
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800">
                  <ChevronDown aria-hidden="true" className="h-4 w-4 text-slate-600 transition-transform group-open:rotate-180 dark:text-slate-300" />
                </span>
              </summary>
              <p className="pb-4 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{item.a}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
