import { DICTIONARIES, DEFAULT_LOCALE } from "./i18n";

/** Canonical origin for metadata, sitemap and JSON-LD. */
export const SITE_URL = (process.env.NEXT_PUBLIC_APP_URL || "https://imei.temdon.uz").replace(/\/$/, "");
export const SITE_NAME = "IMEGO";

/** Live store listing. Add the App Store URL here once Apple approves the iOS app. */
export const PLAY_STORE_URL = "https://play.google.com/store/apps/details?id=uz.temdon.imei";

const uz = DICTIONARIES[DEFAULT_LOCALE];

/** Embeds structured data. `<` is escaped so a string in the data can never close the script tag. */
export function JsonLd({ data }: { data: object }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}

export function homeJsonLd(): object {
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
        description: uz.hero.subtitle,
        applicationCategory: "UtilitiesApplication",
        operatingSystem: "Any",
        browserRequirements: "Requires JavaScript",
        inLanguage: ["uz", "ru", "en"],
        isAccessibleForFree: true,
        offers: { "@type": "Offer", price: "0", priceCurrency: "UZS" },
        featureList: uz.home.features.map((f) => f.title),
        provider: org,
      },
      {
        "@type": "MobileApplication",
        "@id": `${SITE_URL}/#android`,
        name: SITE_NAME,
        url: PLAY_STORE_URL,
        installUrl: PLAY_STORE_URL,
        description: uz.hero.subtitle,
        applicationCategory: "UtilitiesApplication",
        operatingSystem: "Android",
        inLanguage: ["uz", "ru", "en"],
        isAccessibleForFree: true,
        offers: { "@type": "Offer", price: "0", priceCurrency: "UZS" },
        provider: org,
      },
      {
        "@type": "FAQPage",
        "@id": `${SITE_URL}/#faq`,
        inLanguage: "uz",
        mainEntity: uz.home.faq.map(({ q, a }) => ({
          "@type": "Question",
          name: q,
          acceptedAnswer: { "@type": "Answer", text: a },
        })),
      },
    ],
  };
}
