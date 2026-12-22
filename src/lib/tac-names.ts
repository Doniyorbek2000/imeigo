/** Turns the shouted names of the TAC source file ("SAMSUNG GALAXY A30") into readable ones. Used by scripts/build-tac-db.mts. */

const SPECIAL: Record<string, string> = Object.fromEntries(
  [
    "iPhone", "iPad", "iPod", "iQOO", "OnePlus", "BlackBerry", "POCO", "OPPO", "ZTE", "LG", "HTC", "TCL", "BLU", "HMD", "BQ", "UMIDIGI",
    "AT&T", "SE", "XL", "XS", "XR", "FE", "GT", "CE", "LTE", "NFC", "TV", "USB", "HD", "II", "III", "IV", "VI", "VII",
  ].map((w) => [w.toUpperCase(), w]),
);

/** Anything that looks like a model code ("A30S", "SM-S928B") stays as it is. */
function tidyWord(word: string): string {
  const special = SPECIAL[word.toUpperCase()];
  if (special) return special;
  if (/^\(?\d+(ST|ND|RD|TH)$/.test(word)) return word.toLowerCase();
  const isName = (!/\d/.test(word) && word === word.toUpperCase()) || /^[A-Z]{3,}\d{1,2}\+?$/.test(word); // "PRO", "RENO13"
  if (!isName) return word;
  return word.toLowerCase().replace(/[a-z]/, (c) => c.toUpperCase());
}

const tidy = (s: string) => s.split(/\s+/).filter(Boolean).map(tidyWord).join(" ");

/** Only a factory code ("CPH2747", "RMX5253"), not a name a buyer knows. */
const isCode = (model: string) => /^[A-Z]*\d{4,}[A-Z0-9]*$/i.test(model) || /^[A-Z]{2,4}-[A-Z0-9]+$/i.test(model);

/** Brand and model from the source's brand and comma-separated specs; null for rows that name no device. */
export function tidyDevice(rawBrand: string, specs: string): { brand: string; model: string } | null {
  const brand = rawBrand.trim();
  if (!brand || /[<>\t]|https?:|TEST IMEI/i.test(`${brand} ${specs}`)) return null;
  const parts = specs.replace(/\u200b/g, "").split(",").map((p) => p.trim().replace(/^1\+ /, "ONEPLUS "));
  const startsWithBrand = (p: string) => p.toUpperCase().startsWith(`${brand.toUpperCase()} `);
  const withoutBrand = (p: string) => (startsWithBrand(p) ? p.slice(brand.length + 1).trim() : p);

  // "ZTE, ZTE BLADE X10": the first part is often the bare brand and the name comes second.
  const first = parts[0].toUpperCase() === brand.toUpperCase() || parts[0] === "N/A" ? parts.slice(1).find(startsWithBrand) ?? "" : parts[0];
  let model = withoutBrand(first);
  // "OPPO CPH2737, Oppo CPH2737, Oppo Reno 14 5G, 2025": a real name may follow the code.
  if (isCode(model)) {
    const named = parts.slice(1).filter(startsWithBrand).map(withoutBrand).find((p) => /\d/.test(p) && !/\d{4}/.test(p) && !isCode(p));
    if (named) model = named.replace(/ (\((India|China|Global) Model\)|\?)$/i, "");
  }
  return { brand: tidy(brand), model: tidy(model) };
}
