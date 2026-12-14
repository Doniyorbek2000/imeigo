/** CSV for Excel: every cell quoted; the file starts with a BOM so Uzbek/Cyrillic text opens as UTF-8. */

export type CsvValue = string | number | boolean | null | undefined;

const PLAIN_NUMBER = /^[+-]?\d+(\.\d+)?$/;

/**
 * One quoted cell. Text that Excel would run as a formula (starts with = + - @ or a tab/CR) gets a leading
 * apostrophe, except plain numbers such as "+998901234567" or "-5000".
 */
export function csvCell(value: CsvValue): string {
  let s = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(s) && !PLAIN_NUMBER.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export function toCsv(head: string[], rows: CsvValue[][]): string {
  return ["﻿" + head.map(csvCell).join(","), ...rows.map((r) => r.map(csvCell).join(","))].join("\r\n");
}
