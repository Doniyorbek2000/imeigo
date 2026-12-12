"use client";

import { Headphones, Moon, Send, Sun } from "lucide-react";
import { useApp } from "../AppProvider";
import { LOCALE_OPTIONS } from "@/lib/i18n";
import { TELEGRAM_BOT_URL } from "@/lib/app-links";
import { AppScreenHeader } from "./AppScreenHeader";

const optionClass = (selected: boolean) =>
  `flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 px-3 text-sm font-semibold transition-colors ${
    selected
      ? "border-blue-700 bg-blue-50 text-blue-900 dark:border-blue-400 dark:bg-blue-500/15 dark:text-blue-100"
      : "border-transparent bg-slate-100 text-slate-700 active:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:active:bg-slate-700"
  }`;

/** Kit screen _21: app language, appearance, support centre. */
export function SettingsScreen() {
  const { t, locale, setLocale, theme, toggleTheme } = useApp();
  const s = t.app.settings;

  return (
    <div className="mx-auto max-w-md space-y-4 px-4 py-4 standalone:pt-[calc(env(safe-area-inset-top)+1rem)] sm:py-8">
      <AppScreenHeader title={s.title} backHref="/profile" />

      <section aria-labelledby="set-lang" className="rounded-3xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <h2 id="set-lang" className="text-sm font-bold text-slate-900 dark:text-white">
          {s.language}
        </h2>
        <div role="radiogroup" aria-labelledby="set-lang" className="mt-3 grid grid-cols-2 gap-2">
          {LOCALE_OPTIONS.map((o) => (
            <button
              key={o.code}
              type="button"
              role="radio"
              aria-checked={locale === o.code}
              lang={o.code}
              onClick={() => setLocale(o.code)}
              className={optionClass(locale === o.code)}
            >
              {o.name}
            </button>
          ))}
        </div>
      </section>

      <section aria-labelledby="set-theme" className="rounded-3xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <h2 id="set-theme" className="text-sm font-bold text-slate-900 dark:text-white">
          {s.appearance}
        </h2>
        <div role="radiogroup" aria-labelledby="set-theme" className="mt-3 grid grid-cols-2 gap-2">
          {(["light", "dark"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              role="radio"
              aria-checked={theme === mode}
              onClick={() => theme !== mode && toggleTheme()}
              className={optionClass(theme === mode)}
            >
              {mode === "light" ? <Sun aria-hidden className="h-4 w-4" /> : <Moon aria-hidden className="h-4 w-4" />}
              {mode === "light" ? s.light : s.dark}
            </button>
          ))}
        </div>
      </section>

      <section aria-labelledby="set-support" className="rounded-3xl border border-sky-200 bg-sky-50 p-4 dark:border-sky-500/30 dark:bg-sky-500/10">
        <h2 id="set-support" className="flex items-center gap-2 text-base font-bold text-sky-900 dark:text-sky-100">
          <Headphones aria-hidden className="h-5 w-5" />
          {s.supportTitle}
        </h2>
        <p className="mt-1.5 text-sm text-sky-900/80 dark:text-sky-100/80">{s.supportText}</p>
        <a
          href={TELEGRAM_BOT_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 flex min-h-12 items-center justify-center gap-2 rounded-xl bg-blue-700 text-sm font-bold text-white active:bg-blue-800"
        >
          <Send aria-hidden className="h-4 w-4" />
          {s.telegramBtn}
        </a>
      </section>
    </div>
  );
}
