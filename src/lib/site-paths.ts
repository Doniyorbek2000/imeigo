import type { Locale } from "./i18n";

/** Languages with their own URL. Uzbek Cyrillic is a display choice on the Uzbek pages. */
export type UrlLocale = Exclude<Locale, "uz-Cyrl">;
export const URL_LOCALES: readonly UrlLocale[] = ["uz", "ru", "en"];

/** Pages that exist once per language, so search engines can index and link each one. */
export const LOCALIZED_PAGES = {
  home: { uz: "/", ru: "/ru", en: "/en" },
  guide: { uz: "/imei-tekshirish", ru: "/ru/proverka-imei", en: "/en/imei-check" },
} as const satisfies Record<string, Record<UrlLocale, string>>;

export type LocalizedPage = keyof typeof LOCALIZED_PAGES;

export const urlLocale = (locale: Locale): UrlLocale => (locale === "uz-Cyrl" ? "uz" : locale);

/** The language a /ru or /en address stands for; null where the visitor's own choice decides. */
export function pathLocale(pathname: string): "ru" | "en" | null {
  const first = pathname.split("/")[1];
  return first === "ru" || first === "en" ? first : null;
}

/** The same page in another language, or null when the page has a single address. */
export function translatedPath(pathname: string, locale: Locale): string | null {
  const page = Object.values(LOCALIZED_PAGES).find((urls) => Object.values(urls).some((url) => url === pathname));
  return page ? page[urlLocale(locale)] : null;
}

/** hreflang set. Every version lists all of them, itself included; x-default is the Uzbek one. */
export function languageAlternates(page: LocalizedPage, origin = ""): Record<string, string> {
  const urls = LOCALIZED_PAGES[page];
  return { ...Object.fromEntries(URL_LOCALES.map((loc) => [loc, origin + urls[loc]])), "x-default": origin + urls.uz };
}
