import Papa from "papaparse";
import { describe, expect, it } from "vitest";
import { depthSettings, depthStarts } from "../../../tests/fixtures/ecac";
import { schedule, type EngineStartWithAthlete, type EntryInput } from "../startlist";
import { legend } from "./files";
import { exportTable, fileBase, safeCell, sheetColumns, toCsv, type ExportOptions } from "./table";

const starts: EngineStartWithAthlete[] = depthStarts.slice(0, 3).map((s, i) => ({
  ...s,
  gender: i ? "M" : "F",
  country: i === 2 ? "=HYPERLINK(\"http://x\")" : "CAN",
  pb: null,
}));
const entries: EntryInput[] = [
  { kind: "START", startId: starts[0].id },
  { kind: "BREAK", breakMin: 15, resumeAt: null },
  { kind: "START", startId: starts[1].id },
  { kind: "START", startId: starts[2].id },
];
const rows = schedule(entries, new Map(starts.map((s) => [s.id, s])), depthSettings);
const opts: ExportOptions = {
  timeFormat: "24h",
  showLane: false,
  laneLabel: "Zone",
  showWarmup: true,
  showCheckIn: true,
  showStartNumber: false,
};

describe("exportTable", () => {
  it("has the ECAC sheet columns and labelled breaks", () => {
    const t = exportTable(rows, opts);
    expect(t.header).toEqual(["Diver Name", "Gender", "Country", "Discipline", "AP", "Time", "OT", "WT", "Check-in"]);
    expect(t.rows[0]).toMatchObject({ kind: "START", cells: ["Diver Athlete01", "F", "CAN", "CNF", "50", "1:48", "10:30", "9:45", "9:30"] });
    expect(t.rows[1]).toEqual({ kind: "BREAK", label: "BREAK · 15 min · resumes 10:55" });
  });

  it("optional columns", () => {
    const t = exportTable(rows, { ...opts, showWarmup: false, showCheckIn: false, showStartNumber: true, showLane: true });
    expect(t.header).toEqual(["#", "Diver Name", "Gender", "Country", "Discipline", "AP", "Time", "OT", "Zone"]);
    expect(t.rows.flatMap((r) => (r.kind === "START" ? [r.cells[0]] : []))).toEqual(["1", "2", "3"]);
  });
});

describe("sheet kinds", () => {
  it("the athlete sheet is the default and has no blank columns", () => {
    const t = exportTable(rows, opts);
    expect(t.sheet).toBe("ATHLETES");
    expect(t.blank.every((b) => !b)).toBe(true);
    expect(exportTable(rows, { ...opts, sheet: "ATHLETES" })).toEqual(t);
  });

  it("judge sheet: ECAC columns, blank writing columns, no WT or check-in", () => {
    const t = exportTable(rows, { ...opts, sheet: "JUDGES", showLane: true });
    expect(t.header).toEqual(["Diver Name", "Sex", "Country", "Disc", "AP", "OT", "Zone", "RP", "RESULT", "Remarks", "Points", "Judge"]);
    expect(t.blank).toEqual([...Array(7).fill(false), ...Array(5).fill(true)]);
    expect(t.rows[0]).toMatchObject({ cells: ["Diver Athlete01", "F", "CAN", "CNF", "50", "10:30", "1", "", "", "", "", ""] });
    expect(t.rows[1]).toEqual({ kind: "BREAK", label: "BREAK · 15 min · resumes 10:55" });
  });

  it("results sheet: no times or zone, RP to Rank blank", () => {
    const t = exportTable(rows, { ...opts, sheet: "RESULTS", showLane: true, showStartNumber: true });
    expect(t.header).toEqual(["#", "Diver Name", "Gender", "Country", "DISP", "AP", "RP", "Result", "Remark", "Points", "Rank"]);
    // Saved column choices are kept by id, whatever the heading.
    expect(t.ids.slice(-4)).toEqual(["card", "notes", "points", "rank"]);
    expect(t.blank).toEqual([...Array(6).fill(false), ...Array(5).fill(true)]);
    expect(t.rows[3]).toMatchObject({ cells: ["3", "Diver Athlete03", "M", "=HYPERLINK(\"http://x\")", "FIM", "46", "", "", "", "", ""] });
  });

  it("blank columns are empty cells in the CSV", () => {
    const csv = toCsv(exportTable(rows, { ...opts, sheet: "RESULTS" }));
    const parsed = Papa.parse<string[]>(csv.replace(/^﻿/, "")).data;
    expect(parsed[0].slice(-5)).toEqual(["RP", "Result", "Remark", "Points", "Rank"]);
    expect(parsed[1].slice(-5)).toEqual(["", "", "", "", ""]);
  });

  it("the legend explains only the columns on the sheet", () => {
    expect(legend(exportTable(rows, opts))).toBe("OT = official top · WT = warm-up time (OT − 45 min) · Check-in = OT − 60 min");
    expect(legend(exportTable(rows, { ...opts, showWarmup: false, showCheckIn: false }))).toBe("OT = official top");
    expect(legend(exportTable(rows, { ...opts, sheet: "JUDGES" }))).toBe(
      "OT = official top · RP = realized performance · RESULT = card (white, yellow, red)",
    );
    expect(legend(exportTable(rows, { ...opts, sheet: "RESULTS" }))).toBe("RP = realized performance");
  });
});

describe("renamed and hidden columns", () => {
  const custom = { name: { label: "  Athlete " }, country: { hidden: true }, ot: { label: "Top" }, time: { label: "" } };

  it("renames headers (trimmed; empty keeps the default) and leaves hidden ones out of every row", () => {
    const t = exportTable(rows, { ...opts, columns: custom });
    expect(t.header).toEqual(["Athlete", "Gender", "Discipline", "AP", "Time", "Top", "WT", "Check-in"]);
    expect(t.ids).toEqual(["name", "gender", "discipline", "ap", "time", "ot", "wt", "checkIn"]);
    expect(t.rows[0]).toMatchObject({ cells: ["Diver Athlete01", "F", "CNF", "50", "1:48", "10:30", "9:45", "9:30"] });
  });

  it("the legend uses the header as shown", () => {
    expect(legend(exportTable(rows, { ...opts, columns: custom }))).toMatch(/^Top = official top · WT = /);
  });

  it("blank columns keep their writing space when renamed", () => {
    const t = exportTable(rows, { ...opts, sheet: "RESULTS", columns: { rp: { label: "Reached" }, rank: { hidden: true } } });
    expect(t.header.slice(-4)).toEqual(["Reached", "Result", "Remark", "Points"]);
    expect(t.blank.slice(-4)).toEqual([true, true, true, true]);
  });

  it("a renamed header is still made safe in the CSV", () => {
    const csv = toCsv(exportTable(rows, { ...opts, columns: { name: { label: "=cmd" } } }));
    expect(csv.split("\n")[0]).toMatch(/^﻿'=cmd,/);
  });

  it("the editor lists every column the sheet can have, optional ones included", () => {
    expect(sheetColumns(rows, { ...opts, showWarmup: false, showCheckIn: false }).map((c) => c.id)).toEqual([
      "number", "name", "gender", "country", "discipline", "ap", "time", "ot", "wt", "checkIn",
    ]);
    expect(sheetColumns(rows, { ...opts, sheet: "RESULTS", columns: { rp: { hidden: true } } }).map((c) => c.header)).toEqual([
      "#", "Diver Name", "Gender", "Country", "DISP", "AP", "RP", "Result", "Remark", "Points", "Rank",
    ]);
  });
});

describe("CSV", () => {
  it("neutralizes spreadsheet formulas", () => {
    expect(safeCell("=SUM(A1)")).toBe("'=SUM(A1)");
    expect(safeCell("+1")).toBe("'+1");
    expect(safeCell("@cmd")).toBe("'@cmd");
    expect(safeCell("Ana")).toBe("Ana");
    const csv = toCsv(exportTable(rows, opts));
    const parsed = Papa.parse<string[]>(csv.replace(/^﻿/, "")).data;
    expect(parsed[4][2]).toBe("'=HYPERLINK(\"http://x\")");
    expect(parsed[2][0]).toMatch(/^BREAK/);
    expect(parsed[2]).toHaveLength(9);
  });

  it("file names are safe and never empty", () => {
    expect(fileBase("ECAC Depth / Day 1")).toBe("ECAC-Depth-Day-1");
    expect(fileBase("../../etc/passwd")).toBe("etcpasswd");
    expect(fileBase("   ")).toBe("start-list");
  });
});
