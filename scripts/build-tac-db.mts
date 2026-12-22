// Rebuilds data/tac.tsv.gz (lines "TAC<tab>brand<tab>model", sorted) from tac_full.csv of
// https://github.com/MoazEb/tac-database (MIT, licence text in data/tac.LICENSE).
// Usage: npx tsx scripts/build-tac-db.mts <path to tac_full.csv>
import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { tidyDevice } from "../src/lib/tac-names";

const source = process.argv[2];
if (!source) throw new Error("Usage: npx tsx scripts/build-tac-db.mts <path to tac_full.csv>");

/** One CSV line to its fields; the source has no line breaks inside quotes. */
function csvFields(line: string): string[] {
  return [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((m) => (m[1] ?? m[2] ?? "").replace(/""/g, '"').trim());
}

const rows = readFileSync(source, "utf8").replace(/^\uFEFF/, "").split(/\r?\n/).slice(1).filter(Boolean);
const names = new Map<string, string>();
const conflicts = new Set<string>();
let skipped = 0;
for (const row of rows) {
  const [brand = "", rawTac = "", specs = ""] = csvFields(row);
  const tac = rawTac.padStart(8, "0");
  const device = /^\d{8}$/.test(tac) ? tidyDevice(brand, specs) : null;
  if (!device) {
    skipped++;
    continue;
  }
  const name = `${device.brand}\t${device.model}`;
  if (names.has(tac) && names.get(tac)?.split("\t")[0] !== device.brand) conflicts.add(tac);
  if (!names.has(tac)) names.set(tac, name);
}
// Two brands claim the same TAC: no name is better than a wrong one.
for (const tac of conflicts) names.delete(tac);

const text = [...names].sort(([a], [b]) => (a < b ? -1 : 1)).map(([tac, name]) => `${tac}\t${name}\n`).join("");
writeFileSync("data/tac.tsv.gz", gzipSync(text, { level: 9 }));
console.log({ rows: rows.length, written: names.size, skipped, conflicts: conflicts.size, brandOnly: text.match(/\t\n/g)?.length ?? 0 });
