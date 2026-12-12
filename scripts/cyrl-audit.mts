// Dev aid: lists Latin words left in the derived uz-Cyrl dictionary, to review KEEP_LATIN / transliteration rules.
import { DICTIONARIES } from "../src/lib/i18n";

const words = new Map<string, number>();
const walk = (v: unknown): void => {
  if (typeof v === "string") (v.match(/[A-Za-z][A-Za-z']*/g) ?? []).forEach((w) => words.set(w, (words.get(w) ?? 0) + 1));
  else if (v && typeof v === "object") Object.values(v).forEach(walk);
};
walk(DICTIONARIES["uz-Cyrl"]);
console.log([...words].sort((a, b) => b[1] - a[1]).map(([w, n]) => `${w}:${n}`).join(" "));
const c = DICTIONARIES["uz-Cyrl"];
console.log([c.hero.title, c.hero.subtitle, c.roles.difference, c.myPhones.navLink].join("\n"));
