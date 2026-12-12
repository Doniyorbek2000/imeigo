import test from "node:test";
import assert from "node:assert/strict";
import { latinToCyrillic, transliterateDeep } from "../src/lib/uz-cyrillic";
import { DICTIONARIES } from "../src/lib/i18n";

test("transliterates Uzbek digraphs, o'/g' and the glottal stop", () => {
  assert.equal(latinToCyrillic("Telefon holatini tekshiring"), "Телефон ҳолатини текширинг");
  assert.equal(latinToCyrillic("Do'kon kabineti"), "Дўкон кабинети");
  assert.equal(latinToCyrillic("Ro'yxatdan o'tkazish"), "Рўйхатдан ўтказиш");
  assert.equal(latinToCyrillic("Yo'qolgan deb belgilash"), "Йўқолган деб белгилаш");
  assert.equal(latinToCyrillic("ma'lumot"), "маълумот");
  assert.equal(latinToCyrillic("Shartnoma, chiqish, g'alaba"), "Шартнома, чиқиш, ғалаба");
  assert.equal(latinToCyrillic("Ilova tili"), "Илова тили");
  assert.equal(latinToCyrillic("eski yangi"), "эски янги");
});

test("keeps acronyms, brands, numbers, placeholders and URLs as written", () => {
  assert.equal(latinToCyrillic("IMEI kodi"), "IMEI коди");
  assert.equal(latinToCyrillic("IMEGO ilovasi"), "IMEGO иловаси");
  assert.equal(latinToCyrillic("{count} ta telefon"), "{count} та телефон");
  assert.equal(latinToCyrillic("iPhone va Google Play"), "iPhone ва Google Play");
  assert.equal(latinToCyrillic("https://imei.temdon.uz sayti"), "https://imei.temdon.uz сайти");
  assert.equal(latinToCyrillic("*#06# tering"), "*#06# теринг");
  assert.equal(latinToCyrillic("STIR yoki JShShIR"), "СТИР ёки ЖШШИР");
});

test("treats leading and trailing apostrophes as quotes, but word-final o' as a letter", () => {
  assert.equal(latinToCyrillic("'Tekshirish' tugmasi"), "'Текшириш' тугмаси");
  assert.equal(latinToCyrillic("bo'sh"), "бўш");
});

test("transliterateDeep maps every string and keeps keys and shape", () => {
  const out = transliterateDeep({ a: "salom", list: ["bir", "ikki"], n: 3, nested: { b: "Do'kon" } });
  assert.deepEqual(out, { a: "салом", list: ["бир", "икки"], n: 3, nested: { b: "Дўкон" } });
});

test("uz-Cyrl dictionary has the same shape as uz", () => {
  const cyr = DICTIONARIES["uz-Cyrl"];
  const keys = (o: unknown): string[] =>
    o && typeof o === "object" ? Object.entries(o).flatMap(([k, v]) => [k, ...keys(v).map((s) => `${k}.${s}`)]) : [];
  assert.deepEqual(keys(cyr), keys(DICTIONARIES.uz));
  assert.equal(cyr.app.tabs.check, "Текшириш");
});

test("upper-case Uzbek words are transliterated, short acronyms are not", () => {
  assert.equal(latinToCyrillic("XAVFLI: BAZADA QAYD MAVJUD"), "ХАВФЛИ: БАЗАДА ҚАЙД МАВЖУД");
  assert.equal(latinToCyrillic("MDM, SIM, API"), "MDM, SIM, API");
});
