/**
 * Uzbek Latin -> Cyrillic transliteration, used to derive the "uz-Cyrl" dictionary from the Latin one
 * so the two never drift apart. Brand names, acronyms, codes, URLs and {placeholders} stay as written.
 */

const APOSTROPHES = "'ʻʼ‘’`";
const isApostrophe = (ch: string | undefined) => ch !== undefined && APOSTROPHES.includes(ch);

/** Words written in Latin in Cyrillic texts too (brands, products, store names). */
const KEEP_LATIN = new Set([
  "IMEGO", "Google", "Play", "Chrome", "Safari", "Firefox", "Edge", "Android", "iPhone", "iOS", "iPad", "Apple", "App",
  "Store", "Samsung", "Xiaomi", "Redmi", "Huawei", "Luhn", "NasiyaGuard", "Payme", "Click", "Uzum", "OneID", "Telegram",
  "WhatsApp", "Gmail", "Galaxy", "Pro", "Max", "Face", "ID", "Wi", "Fi", "eSIM", "Bluetooth", "USB", "QR", "PIN",
]);

/** Uzbek acronyms that do have a Cyrillic form. */
const ACRONYMS: Record<string, string> = { STIR: "СТИР", JShShIR: "ЖШШИР", JSHSHIR: "ЖШШИР", YaTT: "ЯТТ" };

/** Upper-case Latin tokens of 4+ letters that stay Latin; other 4+ letter caps words are Uzbek (XAVFLI -> ХАВФЛИ). */
const KEEP_CAPS = new Set(["IMEI", "IMEGO", "PAID", "TRUE", "FALSE", "ABCDE", "UZIMEI", "HTTPS", "JSON"]);

const SINGLE: Record<string, string> = {
  a: "а", b: "б", c: "ц", d: "д", f: "ф", g: "г", h: "ҳ", i: "и", j: "ж", k: "к", l: "л", m: "м", n: "н",
  o: "о", p: "п", q: "қ", r: "р", s: "с", t: "т", u: "у", v: "в", w: "в", x: "х", y: "й", z: "з",
};

const VOWELS = "aeiouAEIOU";

function upperIf(isUpper: boolean, cyr: string): string {
  return isUpper ? cyr.toUpperCase() : cyr;
}

/** One Latin word (letters and apostrophes only). */
function transliterateWord(word: string): string {
  if (KEEP_LATIN.has(word)) return word;
  if (word in ACRONYMS) return ACRONYMS[word];
  // ALL-CAPS acronyms (IMEI, MDM, API, TAC) and camel-case product names stay Latin.
  if (/^[A-Z]{2,3}$/.test(word) || KEEP_CAPS.has(word) || /[a-z][A-Z]/.test(word)) return word;
  const allUpper = word.length > 1 && word === word.toUpperCase();

  let out = "";
  for (let i = 0; i < word.length; i++) {
    const ch = word[i];
    const lower = ch.toLowerCase();
    const next = word[i + 1]?.toLowerCase();
    const isUpper = ch !== lower;
    // The second letter of a digraph is upper only in ALL-CAPS words ("Sh" -> "Ш", "SH" -> "Ш").
    const up = isUpper;

    if (isApostrophe(ch)) {
      // A bare apostrophe is the glottal stop (tutuq belgisi): ma'lumot -> маълумот.
      out += i > 0 && i < word.length - 1 ? upperIf(allUpper, "ъ") : ch;
      continue;
    }
    if ((lower === "o" || lower === "g") && isApostrophe(word[i + 1])) {
      out += upperIf(up, lower === "o" ? "ў" : "ғ");
      i += 1;
      continue;
    }
    if (lower === "s" && next === "h") { out += upperIf(up, "ш"); i += 1; continue; }
    if (lower === "c" && next === "h") { out += upperIf(up, "ч"); i += 1; continue; }
    if (lower === "y" && next && "oaue".includes(next)) {
      // yo' is й + ў (yo'q -> йўқ), not ё.
      if (next === "o" && isApostrophe(word[i + 2])) { out += upperIf(up, "й"); continue; }
      const map: Record<string, string> = { o: "ё", a: "я", u: "ю", e: "е" };
      out += upperIf(up, map[next]);
      i += 1;
      continue;
    }
    if (lower === "e") {
      // Word-initial and after-vowel e is э (eski -> эски, poezd -> поэзд).
      const prev = word[i - 1];
      out += upperIf(up, i === 0 || (prev !== undefined && VOWELS.includes(prev)) ? "э" : "е");
      continue;
    }
    const mapped = SINGLE[lower];
    out += mapped ? upperIf(up, mapped) : ch;
  }
  return out;
}

/** Skips {placeholders}, URLs, e-mails and tokens with digits; transliterates every other Latin word. */
export function latinToCyrillic(text: string): string {
  return text.replace(/\{[^}]*\}|https?:\/\/\S+|\S+@\S+|[\w.-]+\.(?:uz|com|ru|org|net)\b\S*|[A-Za-z0-9'ʻʼ‘’`]+/g, (token) => {
    if (token.startsWith("{") || /[@/]/.test(token) || /\.(uz|com|ru|org|net)\b/.test(token)) return token;
    if (/\d/.test(token)) return token;
    // Leading/trailing apostrophes are quote marks, not part of the word.
    const lead = token.match(/^['ʻʼ‘’`]*/)?.[0] ?? "";
    const trail = token.slice(lead.length).match(/['ʻʼ‘’`]*$/)?.[0] ?? "";
    let core = token.slice(lead.length, token.length - trail.length);
    let keepTrail = trail;
    // "o'" / "g'" at the end of a word is a letter, not a closing quote (bo', tog').
    if (trail && /[oOgG]$/.test(core)) {
      core += trail[0];
      keepTrail = trail.slice(1);
    }
    return lead + transliterateWord(core) + keepTrail;
  });
}

/** Deep-maps every string in a dictionary object; keys and non-string values are untouched. */
export function transliterateDeep<T>(value: T): T {
  if (typeof value === "string") return latinToCyrillic(value) as T;
  if (Array.isArray(value)) return value.map((v) => transliterateDeep(v)) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, transliterateDeep(v)])) as T;
  }
  return value;
}
