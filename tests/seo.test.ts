import test from "node:test";
import assert from "node:assert/strict";
import sitemap from "../src/app/sitemap";
import { DICTIONARIES } from "../src/lib/i18n";
import { HOME_META, SITE_URL, homeJsonLd, homeMetadata } from "../src/lib/seo";
import { GUIDE_META } from "../src/components/ImeiGuide";
import { LOCALIZED_PAGES, URL_LOCALES, languageAlternates, pathLocale, translatedPath } from "../src/lib/site-paths";

test("only /ru and /en addresses fix the language", () => {
  assert.equal(pathLocale("/ru"), "ru");
  assert.equal(pathLocale("/en/imei-check"), "en");
  for (const path of ["/", "/report", "/russia", "/english"]) assert.equal(pathLocale(path), null);
});

test("switching language opens the same page's other address", () => {
  assert.equal(translatedPath("/ru/proverka-imei", "en"), "/en/imei-check");
  assert.equal(translatedPath("/ru", "uz-Cyrl"), "/");
  assert.equal(translatedPath("/report", "ru"), null);
});

test("every language version is in the sitemap with the full hreflang set", () => {
  const entries = new Map(sitemap().map((e) => [e.url, e]));
  for (const page of ["home", "guide"] as const) {
    for (const loc of URL_LOCALES) {
      const entry = entries.get(SITE_URL + LOCALIZED_PAGES[page][loc]);
      assert.deepEqual(entry?.alternates?.languages, languageAlternates(page, SITE_URL));
    }
  }
  assert.ok([...entries.keys()].every((url) => !url.endsWith(".txt")));
});

test("titles and descriptions fit a search result", () => {
  for (const meta of [HOME_META, GUIDE_META]) {
    for (const loc of URL_LOCALES) {
      assert.ok(meta[loc].title.length <= 65, `${meta[loc].title} (${meta[loc].title.length})`);
      const { length } = meta[loc].description;
      assert.ok(length >= 110 && length <= 165, `${meta[loc].description} (${length})`);
    }
  }
});

test("each home page describes itself in its own language", () => {
  assert.equal(homeMetadata("ru").alternates?.canonical, "/ru");
  const graph = (homeJsonLd("ru") as { "@graph": { "@type": string; mainEntity?: { name: string }[] }[] })["@graph"];
  const faq = graph.find((node) => node["@type"] === "FAQPage");
  assert.deepEqual(faq?.mainEntity?.map((q) => q.name), DICTIONARIES.ru.home.faq.map(({ q }) => q));
});
