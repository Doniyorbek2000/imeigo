import type { Metadata } from "next";
import Link from "next/link";
import { BookOpenCheck } from "lucide-react";
import { DICTIONARIES, type Dictionary } from "@/lib/i18n";
import { JsonLd, SITE_NAME, SITE_URL } from "@/lib/seo";

/*
 * Server-rendered buyer guide in Uzbek, Russian and English on one URL. The rest of the site switches
 * language on the client only, so this is the page where search engines and AI answer engines can read
 * the Russian and English copy. All copy comes from the i18n dictionaries, so it never drifts from the app.
 */

const PATH = "/imei-tekshirish";

const PAGE = {
  uz: {
    title: "IMEI tekshirish: telefon sotib olishdan oldin to'liq qo'llanma",
    intro: `Ishlatilgan telefon olishdan oldin uning IMEI raqamini ${SITE_NAME} da bepul tekshiring: nasiya qarzi, o'g'irlik yoki MDM blok bor-yo'qligini bilasiz. Quyida IMEI ni topish, natijani tushunish va pul berishdan oldingi tekshiruv ro'yxati.`,
    cta: "IMEI ni hozir tekshirish",
  },
  ru: {
    title: "Проверка IMEI: полное руководство перед покупкой телефона",
    intro: `Перед покупкой б/у телефона бесплатно проверьте его IMEI в ${SITE_NAME}: есть ли неоплаченная рассрочка, отметка о краже или MDM-блокировка. Ниже — как узнать IMEI, что означает результат и что проверить перед оплатой.`,
    cta: "Проверить IMEI сейчас",
  },
  en: {
    title: "IMEI check: the complete guide before buying a used phone",
    intro: `Before buying a used phone in Uzbekistan, check its IMEI on ${SITE_NAME} for free: unpaid installment, theft reports or an MDM lock. Below: how to find the IMEI, what each result means and what to check before you pay.`,
    cta: "Check an IMEI now",
  },
} as const;

type GuideLocale = keyof typeof PAGE;
const ORDER: GuideLocale[] = ["uz", "ru", "en"];
const LANG_LABEL: Record<GuideLocale, string> = { uz: "O'zbekcha", ru: "Русский", en: "English" };

export const metadata: Metadata = {
  title: "IMEI tekshirish — qo'llanma · Проверка IMEI · IMEI check guide",
  description:
    "IMEI raqamini qanday topish (*#06#), telefon nasiyada yoki o'g'irlanganini qanday bilish va sotib olishdan oldingi tekshiruv ro'yxati. Как проверить IMEI телефона в Узбекистане. How to check a phone's IMEI in Uzbekistan.",
  keywords: [
    "IMEI tekshirish", "IMEI qanday topiladi", "telefon nasiyadami", "*#06#",
    "проверить IMEI", "проверка телефона на рассрочку", "IMEI check Uzbekistan",
  ],
  alternates: { canonical: PATH },
  openGraph: { type: "article", url: PATH, title: PAGE.uz.title, description: PAGE.uz.intro, locale: "uz_UZ", alternateLocale: ["ru_RU", "en_US"] },
};

function howToSteps(d: Dictionary) {
  const m = d.howToModal;
  return [
    { name: m.step1Title, text: m.step1Desc },
    { name: m.step2Title, text: m.step2Desc },
    { name: m.step3Title, text: m.step3Desc },
  ];
}

function guideJsonLd(): object {
  const url = `${SITE_URL}${PATH}`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Article",
        "@id": `${url}#article`,
        headline: PAGE.uz.title,
        description: PAGE.uz.intro,
        inLanguage: ["uz", "ru", "en"],
        url,
        mainEntityOfPage: url,
        publisher: { "@id": `${SITE_URL}/#organization` },
        about: { "@id": `${SITE_URL}/#app` },
      },
      ...ORDER.map((loc) => ({
        "@type": "HowTo",
        "@id": `${url}#howto-${loc}`,
        inLanguage: loc,
        name: DICTIONARIES[loc].howToModal.title,
        totalTime: "PT1M",
        step: howToSteps(DICTIONARIES[loc]).map((s, i) => ({ "@type": "HowToStep", position: i + 1, ...s })),
      })),
      // Uzbek FAQ is already the home page's FAQPage; here the Russian and English ones become crawlable.
      ...(["ru", "en"] as const).map((loc) => ({
        "@type": "FAQPage",
        "@id": `${url}#faq-${loc}`,
        inLanguage: loc,
        mainEntity: DICTIONARIES[loc].home.faq.map(({ q, a }) => ({
          "@type": "Question",
          name: q,
          acceptedAnswer: { "@type": "Answer", text: a },
        })),
      })),
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: SITE_NAME, item: SITE_URL },
          { "@type": "ListItem", position: 2, name: PAGE.uz.title, item: url },
        ],
      },
    ],
  };
}

function Heading({ id, children }: { id?: string; children: React.ReactNode }) {
  return (
    <h3 id={id} className="mt-8 text-base font-bold text-slate-900 sm:text-lg dark:text-white">
      {children}
    </h3>
  );
}

function GuideSection({ loc }: { loc: GuideLocale }) {
  const d = DICTIONARIES[loc];
  const page = PAGE[loc];
  const TitleTag = loc === "uz" ? "h1" : "h2";
  return (
    <article id={loc} lang={loc} className="scroll-mt-24 rounded-3xl border border-slate-200 bg-white p-5 sm:p-8 dark:border-slate-800 dark:bg-slate-900">
      <TitleTag className="text-balance text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl dark:text-white">{page.title}</TitleTag>
      <p className="mt-3 text-sm leading-relaxed text-slate-700 sm:text-base dark:text-slate-300">{page.intro}</p>
      <Link
        href="/"
        className="mt-5 inline-flex min-h-11 items-center rounded-full bg-blue-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
      >
        {page.cta}
      </Link>

      <Heading>{d.howToModal.title}</Heading>
      <ol className="mt-3 space-y-3">
        {howToSteps(d).map((s) => (
          <li key={s.name}>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">{s.name}</p>
            <p className="mt-0.5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">{s.text}</p>
          </li>
        ))}
      </ol>

      <Heading>{d.home.howHeading}</Heading>
      <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
        {d.howItWorks.map((s) => (
          <li key={s.title}>
            <strong className="text-slate-900 dark:text-white">{s.title}.</strong> {s.desc}
          </li>
        ))}
      </ul>

      <Heading>{d.home.verdictHeading}</Heading>
      <dl className="mt-3 space-y-2 text-sm leading-relaxed">
        {d.home.verdicts.map((v) => (
          <div key={v.title}>
            <dt className="font-semibold text-slate-900 dark:text-white">{v.title}</dt>
            <dd className="text-slate-700 dark:text-slate-300">{v.desc}</dd>
          </div>
        ))}
      </dl>

      <Heading>{d.result.checklistTitle}</Heading>
      <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
        {d.checklistItems.map((c) => (
          <li key={c.id}>
            <strong className="text-slate-900 dark:text-white">{c.title}.</strong> {c.detail}
          </li>
        ))}
      </ol>

      <Heading>{d.home.faqHeading}</Heading>
      <div className="mt-3 space-y-4">
        {d.home.faq.map(({ q, a }) => (
          <div key={q}>
            <h4 className="text-sm font-semibold text-slate-900 dark:text-white">{q}</h4>
            <p className="mt-1 text-sm leading-relaxed text-slate-700 dark:text-slate-300">{a}</p>
          </div>
        ))}
      </div>
    </article>
  );
}

export default function ImeiGuidePage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6 sm:py-12">
      <JsonLd data={guideJsonLd()} />
      <nav aria-label="Language" className="flex flex-wrap items-center gap-2 text-sm">
        <BookOpenCheck aria-hidden className="h-5 w-5 text-blue-600 dark:text-blue-400" />
        {ORDER.map((loc) => (
          <a
            key={loc}
            href={`#${loc}`}
            lang={loc}
            className="inline-flex min-h-11 items-center rounded-full border border-slate-200 px-4 font-medium text-slate-700 hover:border-blue-500 hover:text-blue-700 dark:border-slate-700 dark:text-slate-300 dark:hover:text-blue-300"
          >
            {LANG_LABEL[loc]}
          </a>
        ))}
      </nav>
      {ORDER.map((loc) => (
        <GuideSection key={loc} loc={loc} />
      ))}
    </div>
  );
}
