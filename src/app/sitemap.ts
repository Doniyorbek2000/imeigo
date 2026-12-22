import type { MetadataRoute } from "next";
import { CONTENT_UPDATED, SITE_URL } from "@/lib/seo";
import { LOCALIZED_PAGES, URL_LOCALES, languageAlternates } from "@/lib/site-paths";

export default function sitemap(): MetadataRoute.Sitemap {
  const localized = (["home", "guide"] as const).flatMap((page) =>
    URL_LOCALES.map((locale) => ({
      url: SITE_URL + LOCALIZED_PAGES[page][locale],
      lastModified: CONTENT_UPDATED,
      alternates: { languages: languageAlternates(page, SITE_URL) },
    })),
  );
  const single = ["/report", "/lost", "/found", "/b2b", "/install", "/privacy"].map((path) => ({
    url: SITE_URL + path,
    lastModified: CONTENT_UPDATED,
  }));
  return [...localized, ...single];
}
