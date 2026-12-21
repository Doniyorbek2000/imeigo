import { validateImeiLuhn } from "./luhn";

/** Finding IMEIs in barcode values, OCR text and chat messages: shared by the web scanner and the Telegram bot. */

const IMEI_LENGTH = 15;
/** EID (32 digits) and ICCID (19-20) sit next to the IMEI on labels and start with 89, which no IMEI does. */
const isSimNumber = (digits: string) => digits.length > IMEI_LENGTH && digits.startsWith("89");

/**
 * Every distinct Luhn-valid IMEI in a scanned value (boxes often print "IMEI1 / IMEI2"). Only a run of exactly
 * one or more whole IMEIs counts: some 15 digits inside a longer number pass Luhn by chance (85% of EIDs).
 */
export function extractImeis(raw: string): string[] {
  const found: string[] = [];
  for (const run of raw.match(/\d{15,}/g) ?? []) {
    if (run.length % IMEI_LENGTH !== 0) continue;
    for (const candidate of run.match(/\d{15}/g) ?? []) {
      if (validateImeiLuhn(candidate).isValid && !found.includes(candidate)) found.push(candidate);
    }
  }
  return found;
}

/** Letters OCR often reads in place of digits inside a number. */
const OCR_DIGIT_FIX: Record<string, string> = { O: "0", o: "0", D: "0", Q: "0", I: "1", l: "1", "|": "1", Z: "2", S: "5", s: "5", B: "8", g: "9" };

/**
 * IMEIs in OCR text from a photo (*#06# screen, box label). Unlike a barcode value, printed IMEIs are
 * often grouped ("35 209900 176148 1") and digits get misread as letters, so per line: fix digit-like
 * letters inside numeric tokens, then join neighbouring digit groups that add up to exactly 15 digits.
 */
export function extractImeisFromText(text: string): string[] {
  const found: string[] = [];
  const add = (imei: string) => !found.includes(imei) && found.push(imei);
  for (const line of text.split(/\r?\n/)) {
    const fixed = line.replace(/[0-9OoDQIl|ZSsBg]{2,}/g, (token) =>
      (token.match(/\d/g)?.length ?? 0) * 2 >= token.length ? token.replace(/[^0-9]/g, (c) => OCR_DIGIT_FIX[c] ?? c) : token,
    );
    // Groups split only by spaces or dashes belong to one printed number; letters ("IMEI2:") start a new
    // one, and digits glued to a label (the "1" of "IMEI1") never start it.
    for (const run of fixed.match(/(?<![A-Za-z\d])\d+(?:[ \-.]{1,2}\d+)*/g) ?? []) {
      const groups = run.split(/[ \-.]+/);
      if (isSimNumber(groups.join(""))) continue;
      for (let i = 0; i < groups.length; i++) {
        if (groups[i].length > 15) {
          extractImeis(groups[i]).forEach(add);
          continue;
        }
        let joined = "";
        for (let j = i; j < groups.length && joined.length < 15; j++) {
          joined += groups[j];
          if (joined.length === 15 && validateImeiLuhn(joined).isValid) add(joined);
        }
      }
    }
  }
  return found;
}

/** First Luhn-valid 15-digit run in a scanned value. */
export function extractImei(raw: string): string | null {
  return extractImeis(raw)[0] ?? null;
}
