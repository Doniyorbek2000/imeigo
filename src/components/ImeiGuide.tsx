import Link from "next/link";
import { ScanLine } from "lucide-react";
import { DICTIONARIES } from "@/lib/i18n";
import { CONTENT_UPDATED, JsonLd, SITE_NAME, SITE_URL } from "@/lib/seo";
import { LOCALIZED_PAGES, URL_LOCALES, type UrlLocale } from "@/lib/site-paths";

/*
 * Buyer guide, server-rendered at one address per language. The lists come from the i18n dictionaries, so they
 * never drift from the app; only the texts written for this page live here.
 */

export const GUIDE_META: Record<UrlLocale, { title: string; description: string }> = {
  uz: {
    title: "IMEI qanday tekshiriladi: xaridor uchun qo'llanma | IMEGO",
    description:
      "IMEI ni *#06# orqali topish, telefon nasiyada yoki o'g'irlanganini bilish va pul berishdan oldin 5 bandli tekshiruv. O'zbekistondagi xaridorlar uchun.",
  },
  ru: {
    title: "Как проверить IMEI телефона в Узбекистане | IMEGO",
    description:
      "Как узнать IMEI через *#06#, проверить телефон на рассрочку и кражу и что осмотреть перед оплатой: чек-лист из 5 пунктов для покупателей в Узбекистане.",
  },
  en: {
    title: "How to check a phone's IMEI in Uzbekistan | IMEGO",
    description:
      "Find the IMEI with *#06#, see whether a used phone is on unpaid installment or reported stolen, and run a 5-point check before you pay in Uzbekistan.",
  },
};

const COPY: Record<UrlLocale, { title: string; answerLabel: string; answer: string; cta: string; contents: string; updated: string; language: string }> = {
  uz: {
    title: "IMEI tekshirish: telefon sotib olishdan oldin to'liq qo'llanma",
    answerLabel: "Qisqa javob",
    answer: `Telefonda *#06# tering va chiqqan 15 xonali raqamni ${SITE_NAME} bosh sahifasiga kiriting. "Nasiyada", "Muddati o'tgan" yoki "Xavfli" chiqsa, telefonni sotib olmang. "Toza" yoki "Bazada yo'q" chiqsa ham, pul berishdan oldin 5 bandli tekshiruvni bajaring. Tekshiruv bepul, ro'yxatdan o'tish shart emas.`,
    cta: "IMEI ni hozir tekshirish",
    contents: "Mundarija",
    updated: "Yangilangan",
    language: "O'zbekcha",
  },
  ru: {
    title: "Проверка IMEI: полное руководство перед покупкой телефона",
    answerLabel: "Короткий ответ",
    answer: `Наберите на телефоне *#06# и введите 15-значный номер на главной странице ${SITE_NAME}. Если результат показывает рассрочку, просрочку или опасность, не покупайте телефон. Если записей нет, всё равно пройдите чек-лист из 5 пунктов перед оплатой. Проверка бесплатна, регистрация не нужна.`,
    cta: "Проверить IMEI сейчас",
    contents: "Содержание",
    updated: "Обновлено",
    language: "Русский",
  },
  en: {
    title: "IMEI check: the complete guide before buying a used phone",
    answerLabel: "Short answer",
    answer: `Dial *#06# on the phone and enter the 15-digit number on the ${SITE_NAME} home page. If the result says installment, overdue or danger, do not buy the phone. If there is no record, still run the 5-point checklist before you pay. The check is free and needs no sign-up.`,
    cta: "Check an IMEI now",
    contents: "Contents",
    updated: "Updated",
    language: "English",
  },
};

const howToSteps = (locale: UrlLocale) => {
  const m = DICTIONARIES[locale].howToModal;
  return [
    { name: m.step1Title, text: m.step1Desc },
    { name: m.step2Title, text: m.step2Desc },
    { name: m.step3Title, text: m.step3Desc },
  ];
};

function guideJsonLd(locale: UrlLocale): object {
  const url = `${SITE_URL}${LOCALIZED_PAGES.guide[locale]}`;
  const organization = { "@type": "Organization", "@id": `${SITE_URL}/#organization`, name: SITE_NAME, url: SITE_URL };
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Article",
        "@id": `${url}#article`,
        headline: COPY[locale].title,
        description: GUIDE_META[locale].description,
        image: `${SITE_URL}${locale === "uz" ? "" : `/${locale}`}/opengraph-image`,
        inLanguage: locale,
        dateModified: CONTENT_UPDATED,
        mainEntityOfPage: url,
        author: organization,
        publisher: organization,
      },
      {
        "@type": "HowTo",
        "@id": `${url}#howto`,
        inLanguage: locale,
        name: DICTIONARIES[locale].howToModal.title,
        step: howToSteps(locale).map((s, i) => ({ "@type": "HowToStep", position: i + 1, ...s })),
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: SITE_NAME, item: SITE_URL + LOCALIZED_PAGES.home[locale] },
          { "@type": "ListItem", position: 2, name: COPY[locale].title, item: url },
        ],
      },
    ],
  };
}

const STRONG = "font-semibold text-slate-900 dark:text-white";
const CARD = "rounded-3xl border border-slate-200 bg-white p-5 sm:p-8 dark:border-slate-800 dark:bg-slate-900";

export function ImeiGuide({ locale }: { locale: UrlLocale }) {
  const d = DICTIONARIES[locale];
  const copy = COPY[locale];
  const terms = (items: { title: string; text: string }[]) => (
    <dl className="space-y-4">
      {items.map((item) => (
        <div key={item.title}>
          <dt className={STRONG}>{item.title}</dt>
          <dd className="mt-1">{item.text}</dd>
        </div>
      ))}
    </dl>
  );
  const sections = [
    { id: "topish", heading: d.howToModal.title, body: terms(howToSteps(locale).map((s) => ({ title: s.name, text: s.text }))) },
    { id: "natija", heading: d.home.verdictHeading, body: terms(d.home.verdicts.map((v) => ({ title: v.title, text: v.desc }))) },
    {
      id: "royxat",
      heading: d.result.checklistTitle,
      body: (
        <ol className="list-decimal space-y-3 pl-5 marker:font-semibold marker:text-blue-700 dark:marker:text-blue-300">
          {d.checklistItems.map((c) => (
            <li key={c.id} className="pl-1">
              <strong className={STRONG}>{c.title}.</strong> {c.detail}
            </li>
          ))}
        </ol>
      ),
    },
    { id: "tizim", heading: d.home.howHeading, body: terms(d.howItWorks.map((s) => ({ title: s.title, text: s.desc }))) },
    { id: "savollar", heading: d.home.faqHeading, body: terms(d.home.faq.map(({ q, a }) => ({ title: q, text: a }))) },
  ];

  return (
    <div lang={locale} className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12">
      <JsonLd data={guideJsonLd(locale)} />
      <div className="mx-auto grid max-w-3xl gap-6 lg:max-w-none lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start lg:gap-8">
        <article className="min-w-0 space-y-6">
          <header className={CARD}>
            <h1 className="text-balance text-2xl font-extrabold tracking-tight text-slate-900 sm:text-4xl dark:text-white">{copy.title}</h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              {copy.updated}: <time dateTime={CONTENT_UPDATED}>{CONTENT_UPDATED.split("-").reverse().join(".")}</time> · {SITE_NAME}
            </p>
            <div className="mt-5 rounded-2xl bg-blue-50 p-4 sm:p-5 dark:bg-blue-500/10">
              <p className="text-sm font-bold text-blue-800 dark:text-blue-200">{copy.answerLabel}</p>
              <p className="mt-1.5 max-w-[70ch] text-base leading-relaxed text-slate-900 dark:text-slate-100">{copy.answer}</p>
            </div>
            <Link
              href={LOCALIZED_PAGES.home[locale]}
              className="mt-5 inline-flex min-h-12 items-center gap-2 rounded-xl bg-blue-600 px-6 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
            >
              <ScanLine aria-hidden className="h-5 w-5" />
              {copy.cta}
            </Link>
          </header>
          {sections.map((s) => (
            <section key={s.id} aria-labelledby={s.id} className={CARD}>
              <h2 id={s.id} className="scroll-mt-24 text-xl font-bold text-slate-900 sm:text-2xl dark:text-white">
                {s.heading}
              </h2>
              <div className="mt-4 max-w-[70ch] text-base leading-relaxed text-slate-700 dark:text-slate-300">{s.body}</div>
            </section>
          ))}
        </article>

        <aside className="space-y-4 max-lg:order-first lg:sticky lg:top-24">
          <nav aria-label="Til / Язык / Language" className="flex flex-wrap gap-2 text-sm">
            {URL_LOCALES.map((loc) => (
              <Link
                key={loc}
                href={LOCALIZED_PAGES.guide[loc]}
                hrefLang={loc}
                lang={loc}
                aria-current={loc === locale ? "page" : undefined}
                className="inline-flex min-h-11 items-center rounded-full border border-slate-200 px-4 font-medium text-slate-700 hover:border-blue-500 hover:text-blue-700 aria-[current=page]:border-blue-600 aria-[current=page]:bg-blue-600 aria-[current=page]:text-white dark:border-slate-700 dark:text-slate-300 dark:hover:text-blue-300 dark:aria-[current=page]:text-white"
              >
                {COPY[loc].language}
              </Link>
            ))}
          </nav>
          <nav aria-label={copy.contents} className="hidden rounded-3xl border border-slate-200 bg-white p-5 text-sm lg:block dark:border-slate-800 dark:bg-slate-900">
            <p className={STRONG}>{copy.contents}</p>
            <ol className="mt-2">
              {sections.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`} className="flex min-h-10 items-center py-1.5 leading-snug text-slate-600 hover:text-blue-700 dark:text-slate-400 dark:hover:text-blue-300">
                    {s.heading}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        </aside>
      </div>
    </div>
  );
}
