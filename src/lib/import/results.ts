import { msg, type Msg } from "~/i18n/message";
import { isTimedDiscipline, normalizeDiscipline, type CompetitionType } from "../disciplines";
import { displayName } from "../names";
import { formatDuration, parseDuration } from "../time";
import { isResultsHeader, resultField, type ResultField } from "./columns";
import { readSpreadsheet, SpreadsheetError, type SheetTable, type Workbook } from "./file";
import { looksLikeDisciplines, suggestEventName } from "./infer";
import { athleteKey, parseGender } from "./rows";

/**
 * A filled-in results file (usually the Results sheet's own CSV or Excel
 * download, completed after the competition). It's a finished list, one row
 * per dive in the order given, so nothing is merged, sorted or calculated:
 * the cells are only tidied so the sheet reads the same throughout. A value
 * that isn't understood is kept as typed and listed in `warnings`.
 */
export interface Results {
  filename: string;
  type: CompetitionType;
  /** The file's columns in its order, with its own headers. */
  columns: { id: string; header: string }[];
  /** Cells as printed. */
  rows: string[][];
  /** Saved with the results, as key and values (see RESULT_WARNINGS). */
  warnings: Msg[];
}

/**
 * The warnings a saved session or project file can hold. `results.warn.saved`
 * is the text itself, from files saved when warnings were kept in English.
 */
export const RESULT_WARNINGS = [
  "results.warn.noName",
  "results.warn.unreadable",
  "results.warn.noRp",
  "results.warn.noRpCard",
  "results.warn.saved",
] as const;

/** As many as the saved state allows. */
export const MAX_RESULT_COLUMNS = 40;
export const MAX_RESULT_CELL = 500;
export const MAX_RESULT_WARNINGS = 100;

/** In place of a performance: did not start, disqualified… */
const NO_PERFORMANCE = /^(dns|dnf|dnq|dq|dsq|n\/?a|[-–—]+)$/i;

const CARDS: [RegExp, string][] = [
  [/^(white|w)( card)?$|^wei(ß|ss)(e karte)?$|^白[色卡咭牌]?$/i, "WHITE"],
  [/^(yellow|y)( card)?$|^gelb(e karte)?$|^[黃黄][色卡咭牌]?$/i, "YELLOW"],
  [/^(red|r)( card)?$|^rot(e karte)?$|^[紅红][色卡咭牌]?$/i, "RED"],
];
const card = (raw: string) => CARDS.find(([re]) => re.test(raw))?.[1] ?? raw;

/** Excel's own noise: 35.800000000000004 → 35.8, and a clock time's seconds (11:45:00 → 11:45). */
function tidy(raw: string): string {
  if (/^-?\d+\.\d{4,}$/.test(raw)) return String(Math.round(Number(raw) * 1000) / 1000);
  return raw.replace(/^(\d{1,2}:\d{2}):00$/, "$1");
}

/**
 * Excel reads a typed `2:59` as 2 h 59 min, which comes out as `2:59:00`.
 * One cell alone can't tell `0:01:00` (one minute) from a typed `0:01` (one
 * second), but its column can: when every time has zero seconds and some have
 * hours, they were all typed as m:ss.
 */
function typedAsMinutes(times: string[]): boolean {
  const parts = times.flatMap((t) => {
    const m = t.match(/^(\d+):\d{2}:(\d{2})$/);
    return m ? [{ h: Number(m[1]), s: Number(m[2]) }] : [];
  });
  return parts.every((p) => p.s === 0) && parts.some((p) => p.h > 0);
}

/** "2:59:00" → "2:59"; null when it isn't a time. */
function time(raw: string, asMinutes: boolean): string | null {
  const sec = parseDuration(asMinutes ? raw.replace(/^(\d+:\d{2}):00$/, "$1") : raw);
  return sec === null ? null : formatDuration(sec);
}

/** "68 m", "68,5" → "68", "68.5"; null when it isn't a distance. */
function meters(raw: string): string | null {
  const m = raw.replace(",", ".").match(/^(\d+(?:\.\d+)?)\s*(?:m|mts?|meters?|metres?|米|公尺)?\.?$/i);
  return m ? tidy(String(Number(m[1]))) : null;
}

function detectType(disciplines: string[]): CompetitionType {
  let depth = 0;
  let pool = 0;
  for (const raw of disciplines) {
    const d = normalizeDiscipline(raw, "POOL");
    // "No fins" alone could be either.
    if (!d || d !== normalizeDiscipline(raw, "DEPTH")) continue;
    if (/^(CWTB?|CNF|FIM)$/.test(d)) depth++;
    else pool++;
  }
  return depth > pool ? "DEPTH" : "POOL";
}

/** A column the app doesn't know gets an id from its header, so hiding or renaming it sticks. */
function otherId(header: string, i: number, taken: Set<string>): string {
  const id = `x${header.replace(/[^A-Za-z0-9]/g, "").slice(0, 16)}`;
  return id === "x" || taken.has(id) ? `x${i}col` : id;
}

interface Column {
  id: string;
  header: string;
  field: ResultField | null;
  get(row: string[]): string;
}

function readColumns(table: SheetTable): Column[] {
  const fields = table.headers.map(resultField);
  const at = (f: ResultField) => fields.indexOf(f);
  // A discipline column with an unusual header is found by its values, as for sign-ups.
  if (at("discipline") < 0) {
    const i = fields.findIndex((f, c) => f === null && looksLikeDisciplines(table.rows, c));
    if (i >= 0) fields[i] = "discipline";
  }
  const filled = (i: number) => table.rows.some((r) => r[i]);
  const first = at("firstName");
  const last = at("lastName");
  const split = at("name") < 0;
  const taken = new Set<string>();
  const out: Column[] = [];
  fields.forEach((field, i) => {
    // Rank or Points left empty in the download aren't printed as empty columns.
    if (field === "private" || !filled(i)) return;
    const header = (table.headers[i] || `Column ${i + 1}`).slice(0, 200);
    if (field === "firstName" || field === "lastName") {
      // First and last name print as one column, as on the start list.
      if (!split || taken.has("name")) return;
      taken.add("name");
      out.push({ id: "name", header: "Diver Name", field: "name", get: (r) => displayName({ firstName: r[first] ?? "", lastName: r[last] ?? "" }) });
      return;
    }
    const known = field !== null && !taken.has(field);
    const id = known ? field : otherId(table.headers[i], i, taken);
    taken.add(id);
    out.push({ id, header, field: known ? field : null, get: (r) => r[i] ?? "" });
  });
  // One fewer than can be saved: typing a remark may add a column.
  return out.slice(0, MAX_RESULT_COLUMNS - 1);
}

/** What a results file lacks, as its header is looked for (so never translated); empty when it can be read. */
function missing(columns: Column[]): string[] {
  const has = (f: ResultField) => columns.some((c) => c.field === f);
  return [!has("name") && "Diver Name", !has("discipline") && "Discipline", !has("rp") && "RP"].filter((m) => m !== false);
}

function toResults(filename: string, table: SheetTable, columns: Column[]): Results {
  const col = (f: ResultField) => columns.find((c) => c.field === f)!;
  const [name, discipline, rp] = [col("name"), col("discipline"), col("rp")];
  const cardCol = columns.find((c) => c.field === "card");
  const warnings: Msg[] = [];

  const rows = table.rows.filter((r) => {
    const cells = r.filter(Boolean);
    // The download's BREAK bars: their times mean nothing in results.
    if (!cells.length || (cells.length === 1 && /^BREAK\b/.test(cells[0]))) return false;
    if (name.get(r)) return true;
    warnings.push(msg("results.warn.noName", { cells: cells.slice(0, 4).join(", ").slice(0, 100) }));
    return false;
  });
  const type = detectType(rows.map(discipline.get));
  const code = (r: string[]) => normalizeDiscipline(discipline.get(r), type) ?? discipline.get(r);
  const timed = (r: string[]) => isTimedDiscipline(code(r));
  const about = (r: string[]) => ({ name: name.get(r).slice(0, 200), discipline: code(r).slice(0, 40) });
  const asMinutes = new Map(
    columns.map((c) => [c.id, typedAsMinutes(rows.filter((r) => c.field === "time" || timed(r)).map(c.get))]),
  );

  const performance = (c: Column, r: string[]): string => {
    const raw = c.get(r);
    if (!raw || NO_PERFORMANCE.test(raw)) return raw.toUpperCase();
    const value = timed(r) ? time(raw, asMinutes.get(c.id)!) : meters(raw);
    if (value === null) {
      warnings.push(msg("results.warn.unreadable", { ...about(r), column: c.header, raw: raw.slice(0, 40), unit: timed(r) ? "time" : "meters" }));
      return raw;
    }
    // "68 m" under RP and a plain number under AP, as on the ECAC results sheet.
    return c.field === "rp" && !timed(r) ? `${value} m` : value;
  };
  const cell = (c: Column, r: string[]): string => {
    const raw = c.get(r);
    switch (c.field) {
      case "name":
        return raw.replace(/\s+/g, " ");
      case "gender":
        return parseGender(raw) ?? raw;
      case "country":
      // The remark is the official record: never touched.
      case "notes":
        return raw;
      case "discipline":
        return code(r);
      case "ap":
      case "pb":
      case "rp":
        return performance(c, r);
      case "time":
        return time(raw, asMinutes.get(c.id)!) ?? raw;
      case "card":
        return card(raw);
      default:
        return tidy(raw);
    }
  };

  const cells = rows.map((r) => {
    const shown = card(cardCol?.get(r) ?? "").slice(0, 40);
    if (!rp.get(r)) warnings.push(shown ? msg("results.warn.noRpCard", { ...about(r), card: shown }) : msg("results.warn.noRp", about(r)));
    return columns.map((c) => cell(c, r).slice(0, MAX_RESULT_CELL));
  });
  return {
    filename: filename.slice(0, MAX_RESULT_CELL),
    type,
    columns: columns.map(({ id, header }) => ({ id, header })),
    rows: cells,
    warnings: warnings.slice(0, MAX_RESULT_WARNINGS),
  };
}

const tablesOf = (table: SheetTable | Workbook): SheetTable[] => ("sheets" in table ? table.sheets.map((s) => s.table) : [table]);

/**
 * The results in a file, or null when it has none: it's sign-ups, or a
 * results form that hasn't been filled in. The first sheet with results wins.
 */
export function findResults(filename: string, table: SheetTable | Workbook): Results | null {
  for (const t of tablesOf(table)) {
    // An RP column that's empty throughout is dropped, so it counts as missing.
    const columns = readColumns(t);
    if (!missing(columns).length) return toResults(filename, t, columns);
  }
  return null;
}

/** Reads a file the user says is results; explains what's wrong when it isn't. */
export async function readResults(file: File): Promise<Results> {
  if (!/\.(csv|tsv|xlsx|xls)$/i.test(file.name)) throw new SpreadsheetError(msg("file.notSpreadsheet"));
  const table = await readSpreadsheet(file);
  const results = findResults(file.name, table);
  if (results) return results;
  const tables = tablesOf(table);
  // Empty columns are dropped: an RP header without an RP column is a blank form.
  if (tables.some((t) => isResultsHeader(t.headers) && missing(readColumns(t)).includes("RP"))) {
    throw new SpreadsheetError(msg("results.error.rpEmpty"));
  }
  const lacks = tables.map((t) => missing(readColumns(t))).sort((a, b) => a.length - b.length)[0];
  const [a, b = "", c = ""] = lacks;
  throw new SpreadsheetError(msg("results.error.noColumn", { n: lacks.length, a, b, c }));
}

/** Each result's athlete and discipline, to compare with a start list. */
export function resultKeys(results: Results): string[] {
  const i = results.columns.findIndex((c) => c.id === "name");
  const j = results.columns.findIndex((c) => c.id === "discipline");
  return results.rows.map((r) => `${athleteKey({ firstName: r[i] ?? "", lastName: "" })}|${r[j] ?? ""}`);
}

/**
 * The event's name from a results file's name. The Results download is named
 * after the form, with dashes for spaces and cut at 60 characters:
 * "11012026---Announcements-Cove-City-Challenge---Pool-Respo-results" →
 * "Cove City Challenge Pool".
 */
export function suggestResultsName(filename: string): string {
  // " (1)": the browser's mark on a second download.
  let base = filename.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/\s*\(\d+\)$/, "");
  if (!/\s/.test(base)) base = base.replace(/[-_]+/g, " ");
  base = base.replace(/[\s_-]*(results?|成績|成绩)$/i, "").replace(/(^|[\s(])resp(o|on|ons|onse|onses)?\)?$/i, "");
  return suggestEventName(`${base}.csv`);
}
