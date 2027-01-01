import type { MessageKey } from "~/i18n/message";
import { MAX_RESULT_CELL, type Results } from "./results";

/**
 * Common remarks, offered as suggestions only. A remark is the official
 * record in the organizer's own words, so any text is fine: it's never
 * checked against this list or changed to match it. The codes are what's
 * printed, so only their meanings are translated.
 */
export const COMMON_REMARKS: { code: string; meaning: MessageKey }[] = [
  { code: "ok", meaning: "remarks.code.ok" },
  { code: "latestart", meaning: "remarks.code.latestart" },
  { code: "pull", meaning: "remarks.code.pull" },
  { code: "under AP", meaning: "remarks.code.underAp" },
  { code: "dqbo", meaning: "remarks.code.dqbo" },
  { code: "dqsp", meaning: "remarks.code.dqsp" },
  { code: "dqairways", meaning: "remarks.code.dqairways" },
  { code: "dqtouch", meaning: "remarks.code.dqtouch" },
  { code: "dqlatestart", meaning: "remarks.code.dqlatestart" },
  { code: "dqpull", meaning: "remarks.code.dqpull" },
  { code: "dqother", meaning: "remarks.code.dqother" },
];

const columnOf = (results: Results, id: string) => results.columns.findIndex((c) => c.id === id);

/** Each result as the remarks editor shows it, in the sheet's order. */
export function remarkRows(results: Results) {
  const [name, discipline, rp, card, notes] = ["name", "discipline", "rp", "card", "notes"].map((id) => columnOf(results, id));
  return results.rows.map((r) => ({
    name: r[name] ?? "",
    discipline: r[discipline] ?? "",
    rp: r[rp] ?? "",
    card: r[card] ?? "",
    remark: r[notes] ?? "",
  }));
}

/** The results with one row's remark replaced. A file without a remarks column gets one, after the card. */
export function setRemark(results: Results, row: number, text: string): Results {
  const remark = text.trim().slice(0, MAX_RESULT_CELL);
  const at = columnOf(results, "notes");
  if (!results.rows[row] || (results.rows[row][at] ?? "") === remark) return results;
  if (at >= 0) return { ...results, rows: results.rows.map((r, i) => (i === row ? r.map((c, j) => (j === at ? remark : c)) : r)) };
  const card = columnOf(results, "card");
  const before = (card >= 0 ? card : columnOf(results, "rp")) + 1;
  const insert = <T,>(cells: T[], cell: T) => [...cells.slice(0, before), cell, ...cells.slice(before)];
  return {
    ...results,
    columns: insert(results.columns, { id: "notes", header: "Remark" }),
    rows: results.rows.map((r, i) => insert(r, i === row ? remark : "")),
  };
}
