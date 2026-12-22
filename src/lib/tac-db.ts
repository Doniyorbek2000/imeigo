// Server only: reads the 277k-model file from disk. Client code uses ./device-name.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import type { TacDeviceInfo } from "./device-name";

let table: Buffer | null = null;

/** "\nTAC<tab>brand<tab>model\n..." built by scripts/build-tac-db.mts; about 8 MB, loaded on first use. */
function loadTable(): Buffer {
  try {
    return Buffer.concat([Buffer.from("\n"), gunzipSync(readFileSync(join(process.cwd(), "data", "tac.tsv.gz")))]);
  } catch (err) {
    // The debt and theft check must keep working without model names.
    console.error("[tac-db] model file not loaded:", err);
    return Buffer.alloc(0);
  }
}

/** Brand and model by the first 8 digits of the IMEI; both are "" when the TAC is not in the database. */
export function decodeTac(imeiOrTac: string): TacDeviceInfo {
  const tac = imeiOrTac.replace(/\D/g, "").slice(0, 8);
  table ??= loadTable();
  // shortcut: linear scan, a few ms per lookup; switch to binary search (lines are sorted) if lookups run in bulk.
  const start = table.indexOf(`\n${tac}\t`);
  if (start < 0) return { tac, brand: "", model: "", recognized: false };
  const [, brand, model] = table.toString("utf8", start + 1, table.indexOf("\n", start + 1)).split("\t");
  return { tac, brand, model, recognized: model !== "" };
}
