import type { Results } from "../import/results";
import { RESULT_HEADERS, type ExportTable, type SheetColumns } from "./table";

/**
 * An uploaded results file as the Results sheet's table, so print, CSV and
 * Excel treat it like every other sheet. The file decides the columns and
 * their contents (countries included: they're printed as the file has them).
 * Columns the sheet knows get its own headings, whatever the file calls them,
 * and the sheet's column choices (hidden, renamed, #) apply on top.
 */

const NUMBER = { id: "number", header: "#" };
const heading = (c: { id: string; header: string }) => (RESULT_HEADERS as Record<string, string>)[c.id] ?? c.header;

/** Every column the sheet can have, for the column editor. */
export const resultColumns = (results: Results) => [NUMBER, ...results.columns.map((c) => ({ id: c.id, header: heading(c) }))];

export function resultsTable(results: Results, o: { showStartNumber: boolean; columns?: SheetColumns }): ExportTable {
  const chosen = o.columns ?? {};
  const cols = [
    ...(o.showStartNumber ? [{ ...NUMBER, cell: (_: string[], n: number) => String(n) }] : []),
    ...results.columns.map((c, i) => ({ id: c.id, header: heading(c), cell: (r: string[]) => r[i] ?? "" })),
  ].filter((c) => !chosen[c.id]?.hidden);
  return {
    sheet: "RESULTS",
    ids: cols.map((c) => c.id),
    header: cols.map((c) => chosen[c.id]?.label?.trim() || c.header),
    blank: cols.map(() => false),
    rows: results.rows.map((r, i) => ({ kind: "START", group: i + 1, cells: cols.map((c) => c.cell(r, i + 1)) })),
  };
}
