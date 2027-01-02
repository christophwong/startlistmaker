import Papa from "papaparse";
import { msg, UserError } from "~/i18n/message";
import { autoMap, isResultsHeader } from "./columns";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const MAX_ROWS = 2000;

export interface SheetTable {
  headers: string[];
  rows: string[][];
}

export interface NamedSheet {
  name: string;
  table: SheetTable;
}

/** A workbook's tables: `headers`/`rows` are the best sheet's, `sheets` all of them. */
export interface Workbook extends SheetTable {
  sheet: string;
  sheets: NamedSheet[];
}

/**
 * The sheet whose headers auto-map the most fields; ties go to the first.
 * A workbook's first tab is often a curated copy, not the raw responses.
 */
export function bestSheet(sheets: NamedSheet[]): NamedSheet {
  const score = (s: NamedSheet) =>
    s.table.rows.length ? Object.keys(autoMap(s.table.headers)).length : -1;
  return sheets.reduce((best, s) => (score(s) > score(best) ? s : best));
}

/** Converts every sheet, dropping empty ones; fails only when none is usable. */
export function toWorkbook(sheets: { sheet: string; data: unknown[][] }[]): Workbook {
  const named: NamedSheet[] = [];
  let firstError: SpreadsheetError | null = null;
  for (const s of sheets) {
    try {
      named.push({ name: s.sheet, table: toTable(s.data) });
    } catch (e) {
      if (!(e instanceof SpreadsheetError)) throw e;
      firstError ??= e;
    }
  }
  if (!named.length) throw firstError ?? new SpreadsheetError(msg("file.empty"));
  const best = bestSheet(named);
  return { ...best.table, sheet: best.name, sheets: named };
}

export class SpreadsheetError extends UserError {}

const pad = (n: number) => String(n).padStart(2, "0");

/** Excel stores times as dates on 1899-12-30; keep those as h:mm:ss. */
function cellToString(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) {
    if (value.getUTCFullYear() <= 1900) {
      return `${value.getUTCHours()}:${pad(value.getUTCMinutes())}:${pad(value.getUTCSeconds())}`;
    }
    return value.toISOString().slice(0, 10);
  }
  return String(value).trim();
}

/** How far down a results header is looked for: the Excel download has the event's title lines above it. */
const MAX_TITLE_ROWS = 20;

export function toTable(cells: unknown[][]): SheetTable {
  const rows = cells.map((r) => r.map(cellToString));
  const results = rows.slice(0, MAX_TITLE_ROWS).findIndex(isResultsHeader);
  const headerIndex = results >= 0 ? results : rows.findIndex((r) => r.some(Boolean));
  if (headerIndex === -1) throw new SpreadsheetError(msg("file.empty"));
  const headers = rows[headerIndex];
  while (rows.length && !rows[rows.length - 1].some(Boolean)) rows.pop();
  const data = rows
    .slice(headerIndex + 1)
    .map((r) => headers.map((_, i) => r[i] ?? ""));
  if (data.length > MAX_ROWS) throw new SpreadsheetError(msg("file.tooManyRows", { rows: data.length, limit: MAX_ROWS }));
  return { headers, rows: data };
}

export function parseCsv(text: string): SheetTable {
  const result = Papa.parse<string[]>(text.replace(/^﻿/, ""), {
    // Keep blank lines so row numbers match the spreadsheet.
    skipEmptyLines: false,
  });
  if (result.errors.length && !result.data.length) {
    throw new SpreadsheetError(msg("file.csvUnreadable", { reason: result.errors[0].message }));
  }
  return toTable(result.data);
}

/**
 * Cells copied from Google Sheets or Excel arrive as tab-separated text.
 * Anything without a tab is treated as CSV.
 */
export function parsePasted(text: string): SheetTable {
  if (text.length > MAX_UPLOAD_BYTES) throw new SpreadsheetError(msg("file.pasteTooLarge"));
  if (!text.trim()) throw new SpreadsheetError(msg("file.pasteEmpty"));
  const delimiter = text.split("\n", 1)[0].includes("\t") ? "\t" : ",";
  const result = Papa.parse<string[]>(text.replace(/^﻿/, ""), { delimiter, skipEmptyLines: false });
  return toTable(result.data);
}

/** Google exports UTF-8, but Excel in Western Europe saves CSV as Windows-1252, where "ü" isn't valid UTF-8. */
async function readText(file: File): Promise<string> {
  const bytes = await file.arrayBuffer();
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder(isBig5(new Uint8Array(bytes)) ? "big5" : "windows-1252").decode(bytes);
  }
}

/**
 * Whether text that isn't UTF-8 is Big5 (a Hong Kong or Taiwan Excel's CSV)
 * rather than Windows-1252. "ü" and a letter after it are also valid Big5, so
 * it looks at the bytes: common characters start with A4–C6, where 1252 has
 * few letters, and their second byte is often above 7F too, which two accented
 * letters in a row would need.
 */
function isBig5(bytes: Uint8Array): boolean {
  let pairs = 0;
  let common = 0;
  let high = 0;
  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] < 0x80) continue;
    const [lead, trail] = [bytes[i], bytes[++i] ?? 0];
    if (lead < 0x81 || lead > 0xfe || !((trail >= 0x40 && trail <= 0x7e) || (trail >= 0xa1 && trail <= 0xfe))) return false;
    pairs++;
    if (lead >= 0xa1 && lead <= 0xc6) common++;
    if (trail >= 0xa1) high++;
  }
  return common / pairs > 0.7 && high / pairs > 0.25;
}

/**
 * Reads an uploaded file in the browser; nothing is sent anywhere. CSV gives
 * one table, XLSX every sheet (the Excel reader is loaded only when needed).
 */
export async function readSpreadsheet(file: File): Promise<SheetTable | Workbook> {
  if (file.size === 0) throw new SpreadsheetError(msg("file.empty"));
  if (file.size > MAX_UPLOAD_BYTES) throw new SpreadsheetError(msg("file.tooLarge"));
  const name = file.name.toLowerCase();
  if (name.endsWith(".xlsx")) {
    try {
      const { default: readXlsxFile } = await import("read-excel-file/browser");
      const sheets = await readXlsxFile(file);
      return toWorkbook(sheets as { sheet: string; data: unknown[][] }[]);
    } catch (e) {
      if (e instanceof SpreadsheetError) throw e;
      throw new SpreadsheetError(msg("file.excelUnreadable"));
    }
  }
  if (name.endsWith(".xls")) throw new SpreadsheetError(msg("file.oldExcel"));
  if (name.endsWith(".tsv") || name.endsWith(".csv") || file.type.includes("csv")) {
    const text = await readText(file);
    // Text files never contain NUL; a binary file renamed .csv does.
    if (text.includes("\0")) throw new SpreadsheetError(msg("file.notFormsExport"));
    return name.endsWith(".tsv") ? parsePasted(text) : parseCsv(text);
  }
  throw new SpreadsheetError(msg("file.notFormsExport"));
}
