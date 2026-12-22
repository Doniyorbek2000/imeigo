import type { Metadata } from "next";
import { DICTIONARIES } from "./i18n";
import { LOCALIZED_PAGES, URL_LOCALES, languageAlternates, type LocalizedPage, type UrlLocale } from "./site-paths";

/** Canonical origin for metadata, sitemap and JSON-LD. */
export const SITE_URL = (process.env.NEXT_PUBLIC_APP_URL || "https://imei.temdon.uz").replace(/\/$/, "");
export const SITE_NAME = "IMEGO";

/** Live store listing. Add the App Store URL here once Apple approves the iOS app. */
export const PLAY_STORE_URL = "https://play.google.com/store/apps/details?id=uz.temdon.imei";

/** Last real change to the public pages: search engines ignore a sitemap whose dates are always "now". */
export const CONTENT_UPDATED = "2026-12-22";

type PageMeta = Record<UrlLocale, { title: string; description: string }>;

export const HOME_META: PageMeta = {
  uz: {
    title: "IMEI tekshirish: nasiya, o'g'irlangan, bloklangan | IMEGO",
    description:
      "Telefon olishdan oldin IMEI ni bepul tekshiring: nasiya qarzi bormi, o'g'irlangan, yo'qolgan yoki MDM bilan bloklanganmi. Ro'yxatdan o'tmasdan, 24/7.",
  },
  ru: {
    title: "Проверка IMEI в Узбекистане: рассрочка, кража | IMEGO",
    description:
      "Бесплатно проверьте IMEI перед покупкой телефона: есть ли долг по рассрочке, числится ли он украденным, потерянным или заблокированным. Без регистрации.",
  },
  en: {
    title: "IMEI check Uzbekistan: installment, stolen, locked | IMEGO",
    description:
      "Check a phone's IMEI for free before you buy it in Uzbekistan: unpaid installment, theft or loss reports and MDM locks. No sign-up, no personal data.",
  },
};

const OG_LOCALE: Record<UrlLocale, string> = { uz: "uz_UZ", ru: "ru_RU", en: "en_US" };

/** Metadata of a page that exists once per language: own canonical, hreflang and share card. */
export function localizedMetadata(page: LocalizedPage, locale: UrlLocale, meta: PageMeta, type: "website" | "article" = "website"): Metadata {
  const { title, description } = meta[locale];
  const url = LOCALIZED_PAGES[page][locale];
  const images = [{ url: locale === "uz" ? "/opengraph-image" : `/${locale}/opengraph-image`, width: 1200, height: 630, alt: title }];
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url, languages: languageAlternates(page) },
    openGraph: {
      type,
      url,
      siteName: SITE_NAME,
      title,
      description,
      images,
      locale: OG_LOCALE[locale],
      alternateLocale: URL_LOCALES.filter((loc) => loc !== locale).map((loc) => OG_LOCALE[loc]),
    },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

export const homeMetadata = (locale: UrlLocale): Metadata => localizedMetadata("home", locale, HOME_META);

/** Embeds structured data. `<` is escaped so a string in the data can never close the script tag. */
export function JsonLd({ data }: { data: object }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}

export function homeJsonLd(locale: UrlLocale): object {
  const { hero, home } = DICTIONARIES[locale];
  const pageUrl = `${SITE_URL}${LOCALIZED_PAGES.home[locale]}`;
  const org = { "@id": `${SITE_URL}/#organization` };
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        ...org,
        name: SITE_NAME,
        url: SITE_URL,
        logo: `${SITE_URL}/brand/imego-logo.png`,
        legalName: "TGROUP LLC",
        taxID: "312963267",
        duns: "319879785",
        address: {
          "@type": "PostalAddress",
          streetAddress: "Xamid Olimjon ko'chasi, 115",
          addressLocality: "Chust",
          addressRegion: "Namangan",
          addressCountry: "UZ",
        },
        areaServed: { "@type": "Country", name: "Uzbekistan" },
        sameAs: [PLAY_STORE_URL],
      },
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}/#website`,
        name: SITE_NAME,
        url: SITE_URL,
        inLanguage: ["uz", "ru", "en"],
        publisher: org,
        potentialAction: {
          "@type": "SearchAction",
          target: { "@type": "EntryPoint", urlTemplate: `${SITE_URL}/?imei={imei}` },
          "query-input": "required name=imei",
        },
      },
      {
        "@type": "WebApplication",
        "@id": `${SITE_URL}/#app`,
        name: SITE_NAME,
        url: SITE_URL,
        description: hero.subtitle,
        applicationCategory: "UtilitiesApplication",
        operatingSystem: "Any",
        browserRequirements: "Requires JavaScript",
        inLanguage: ["uz", "ru", "en"],
        isAccessibleForFree: true,
        offers: { "@type": "Offer", price: "0", priceCurrency: "UZS" },
        featureList: home.features.map((f) => f.title),
        provider: org,
      },
      {
        "@type": "MobileApplication",
        "@id": `${SITE_URL}/#android`,
        name: SITE_NAME,
        url: PLAY_STORE_URL,
        installUrl: PLAY_STORE_URL,
        description: hero.subtitle,
        applicationCategory: "UtilitiesApplication",
        operatingSystem: "Android",
        inLanguage: ["uz", "ru", "en"],
        isAccessibleForFree: true,
        offers: { "@type": "Offer", price: "0", priceCurrency: "UZS" },
        provider: org,
      },
      {
        "@type": "FAQPage",
        "@id": `${pageUrl}#faq`,
        inLanguage: locale,
        mainEntity: home.faq.map(({ q, a }) => ({
          "@type": "Question",
          name: q,
          acceptedAnswer: { "@type": "Answer", text: a },
        })),
      },
    ],
  };
}
