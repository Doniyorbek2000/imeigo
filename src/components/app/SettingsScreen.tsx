"use client";

import { Check, Globe, Headphones, Moon, Palette, Send, Sun, type LucideIcon } from "lucide-react";
import { useApp } from "../AppProvider";
import { LOCALE_OPTIONS } from "@/lib/i18n";
import { TELEGRAM_BOT_URL } from "@/lib/app-links";
import { AppScreenHeader } from "./AppScreenHeader";

const CARD =
  "rounded-[1.75rem] border border-white bg-white/90 p-4 shadow-[0_10px_30px_-12px_rgba(13,148,136,0.25)] dark:border-slate-800 dark:bg-slate-900/90";

const optionClass = (isSelected: boolean) =>
  `relative flex min-h-14 items-center gap-3 rounded-2xl border-2 px-3 text-left text-sm font-semibold transition-colors ${
    isSelected
      ? "border-teal-400 bg-gradient-to-br from-teal-50 to-emerald-50 text-slate-900 dark:border-teal-500/60 dark:from-teal-500/15 dark:to-emerald-500/10 dark:text-white"
      : "border-slate-100 bg-slate-50 text-slate-700 active:bg-slate-100 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300 dark:active:bg-slate-800"
  }`;

/** Card heading: coloured icon tile and title, as in the profile menu. */
function SectionTitle({ id, icon: Icon, tone, children }: { id: string; icon: LucideIcon; tone: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="flex items-center gap-3 text-base font-bold text-slate-900 dark:text-white">
      <span aria-hidden className={`flex h-10 w-10 items-center justify-center rounded-2xl text-white shadow-sm ${tone}`}>
        <Icon className="h-5 w-5" />
      </span>
      {children}
    </h2>
  );
}

function SelectedMark({ isSelected }: { isSelected: boolean }) {
  if (!isSelected) return null;
  return (
    <span aria-hidden className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-teal-600 text-white ring-2 ring-white dark:ring-slate-900">
      <Check className="h-3 w-3" strokeWidth={3} />
    </span>
  );
}

/** Kit screen _21: app language, appearance, support centre. */
export function SettingsScreen() {
  const { t, locale, setLocale, theme, toggleTheme } = useApp();
  const s = t.app.settings;

  return (
    <div className="relative isolate mx-auto max-w-md space-y-4 px-4 pb-6 pt-4 standalone:pt-[calc(env(safe-area-inset-top)+1rem)] sm:py-8">
      {/* Mint glow behind the heading, as on the other app screens. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 -top-16 -z-10 h-80 bg-[radial-gradient(60%_55%_at_85%_10%,rgba(45,212,191,0.35),transparent_70%),radial-gradient(45%_40%_at_10%_30%,rgba(167,243,208,0.35),transparent_70%)] dark:opacity-40"
      />
      <AppScreenHeader title={s.title} backHref="/profile" />

      <section aria-labelledby="set-lang" className={CARD}>
        <SectionTitle id="set-lang" icon={Globe} tone="bg-gradient-to-br from-emerald-500 to-green-700">
          {s.language}
        </SectionTitle>
        <div role="radiogroup" aria-labelledby="set-lang" className="mt-4 grid grid-cols-2 gap-2.5">
          {LOCALE_OPTIONS.map((o) => {
            const isSelected = locale === o.code;
            return (
              <button
                key={o.code}
                type="button"
                role="radio"
                aria-checked={isSelected}
                lang={o.code}
                onClick={() => setLocale(o.code)}
                className={optionClass(isSelected)}
              >
                <span
                  aria-hidden
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold ${
                    isSelected ? "bg-teal-600 text-white" : "bg-white text-slate-700 shadow-sm dark:bg-slate-900 dark:text-slate-300"
                  }`}
                >
                  {o.label}
                </span>
                <span className="min-w-0">{o.name}</span>
                <SelectedMark isSelected={isSelected} />
              </button>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="set-theme" className={CARD}>
        <SectionTitle id="set-theme" icon={Palette} tone="bg-gradient-to-br from-amber-400 to-orange-600">
          {s.appearance}
        </SectionTitle>
        <div role="radiogroup" aria-labelledby="set-theme" className="mt-4 grid grid-cols-2 gap-2.5">
          {(["light", "dark"] as const).map((mode) => {
            const isSelected = theme === mode;
            const isLight = mode === "light";
            return (
              <button
                key={mode}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => !isSelected && toggleTheme()}
                className={`${optionClass(isSelected)} flex-col items-stretch gap-2 py-3`}
              >
                {/* Mini preview of the app in that mode. */}
                <span
                  aria-hidden
                  className={`flex h-16 flex-col gap-1.5 rounded-xl p-2 ${isLight ? "bg-white shadow-sm ring-1 ring-slate-200" : "bg-slate-900 ring-1 ring-slate-700"}`}
                >
                  <span className={`h-2 w-10 rounded-full ${isLight ? "bg-slate-300" : "bg-slate-600"}`} />
                  <span className="flex flex-1 gap-1.5">
                    <span className={`flex-1 rounded-md ${isLight ? "bg-teal-100" : "bg-teal-500/30"}`} />
                    <span className={`flex-1 rounded-md ${isLight ? "bg-amber-100" : "bg-amber-500/25"}`} />
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  {isLight ? <Sun aria-hidden className="h-4 w-4 text-amber-500" /> : <Moon aria-hidden className="h-4 w-4 text-indigo-500 dark:text-indigo-300" />}
                  {isLight ? s.light : s.dark}
                </span>
                <SelectedMark isSelected={isSelected} />
              </button>
            );
          })}
        </div>
      </section>

      <section
        aria-labelledby="set-support"
        className="relative overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-teal-500 to-teal-800 p-5 text-white shadow-[0_14px_34px_-14px_rgba(13,148,136,0.6)]"
      >
        <Headphones aria-hidden className="pointer-events-none absolute -bottom-4 -right-3 h-28 w-28 text-white/10" strokeWidth={1.5} />
        <h2 id="set-support" className="relative flex items-center gap-3 text-lg font-bold text-white">
          <span aria-hidden className="flex h-10 w-10 items-center justify-center rounded-2xl bg-white/20">
            <Headphones className="h-5 w-5" />
          </span>
          {s.supportTitle}
        </h2>
        <p className="relative mt-2 text-sm text-teal-50">{s.supportText}</p>
        <a
          href={TELEGRAM_BOT_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="relative mt-4 flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-white text-sm font-bold text-teal-900 shadow-sm transition-transform active:scale-[0.98]"
        >
          <Send aria-hidden className="h-4 w-4" />
          {s.telegramBtn}
        </a>
      </section>
    </div>
  );
}
