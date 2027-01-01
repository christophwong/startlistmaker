import { MAX_RESULT_CELL, type Results } from "./results";

/**
 * Common remarks, offered as suggestions only. A remark is the official
 * record in the organizer's own words, so any text is fine: it's never
 * checked against this list or changed to match it.
 */
export const COMMON_REMARKS: { code: string; meaning: string }[] = [
  { code: "ok", meaning: "valid dive" },
  { code: "latestart", meaning: "late start" },
  { code: "pull", meaning: "pulling" },
  { code: "under AP", meaning: "less than announced" },
  { code: "dqbo", meaning: "disqualified: blackout" },
  { code: "dqsp", meaning: "disqualified: surface protocol" },
  { code: "dqairways", meaning: "disqualified: submerged airways" },
  { code: "dqtouch", meaning: "disqualified: touch" },
  { code: "dqlatestart", meaning: "disqualified: late start" },
  { code: "dqpull", meaning: "disqualified: pulling" },
  { code: "dqother", meaning: "disqualified: other rule" },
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
