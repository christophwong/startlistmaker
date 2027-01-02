import { describe, expect, it } from "vitest";
import { t as text } from "~/i18n";
import { UserError } from "~/i18n/message";
import { resultColumns, resultsTable } from "../export/results";
import { toCsv } from "../export/table";
import { parseCsv, parsePasted, toTable, toWorkbook } from "./file";
import { setRemark } from "./remarks";
import { findResults, readResults, suggestResultsName } from "./results";

/** A time as read-excel-file gives it: Excel stores a typed 2:59 as 2 h 59 min. */
const typed = (h: number, min: number, s = 0) => new Date(Date.UTC(1899, 11, 31, h, min, s));

const HEADER = ["Diver Name", "Gender", "Country", "Discipline", "AP", "RP", "Card", "Notes", "Points"];
/** The shape of a real file: the Results download, completed and saved in Excel. */
const filled: unknown[][] = [
  HEADER,
  ["Ana Reef", "F", "Canada", "STA", typed(1, 0), typed(2, 59), "WHITE", "ok", 35.800000000000004],
  ["Bo Kelp", "M", "China", "STA", typed(0, 1), typed(3, 52), "WHITE", "ok", 46.4],
  ["Cy Tide", "M", "USA", "STA", typed(4, 0), typed(4, 5), "YELLOW", "latestart", 48],
  ["Ana Reef", "F", "Canada", "DNF", 33, "125 m", "WHITE", "ok", 62.5],
  ["Bo Kelp", "M", "China", "DYNB", 40, "101 m", "RED", "dqsp,dqother", 0],
];
const read = (cells: unknown[][], filename = "results.xlsx") => findResults(filename, toTable(cells));
const cells = (rows: unknown[][]) => read([HEADER, ...rows])!.rows;

describe("findResults", () => {
  it("reads a completed Results download: same rows, same order, an athlete's dives kept apart", () => {
    const r = read(filled)!;
    expect(r.type).toBe("POOL");
    expect(r.columns.map((c) => c.header)).toEqual(HEADER);
    expect(r.rows).toEqual([
      ["Ana Reef", "F", "Canada", "STA", "1:00", "2:59", "WHITE", "ok", "35.8"],
      // 0:01 was typed as one second; on its own the cell would read as one minute.
      ["Bo Kelp", "M", "China", "STA", "0:01", "3:52", "WHITE", "ok", "46.4"],
      ["Cy Tide", "M", "USA", "STA", "4:00", "4:05", "YELLOW", "latestart", "48"],
      ["Ana Reef", "F", "Canada", "DNF", "33", "125 m", "WHITE", "ok", "62.5"],
      ["Bo Kelp", "M", "China", "DYNB", "40", "101 m", "RED", "dqsp,dqother", "0"],
    ]);
    expect(r.warnings).toEqual([]);
  });

  it("reads a CSV saved by a German Excel: semicolons, Windows-1252, decimal commas, no contact details", async () => {
    const csv = "Name;Land;Disziplin;AP;RP;Karte;Bemerkungen;Punkte;Telefonnummer\r\nJörg Weiß;Österreich;DNF;50;68,5;weiß;ok;34,25;0171 2345678\r\n";
    const bytes = Uint8Array.from(csv, (c) => c.charCodeAt(0));
    const r = await readResults(new File([bytes], "Ergebnisse.csv"));
    expect(r.columns.map((c) => c.header)).toEqual(["Name", "Land", "Disziplin", "AP", "RP", "Karte", "Bemerkungen", "Punkte"]);
    expect(r.rows).toEqual([["Jörg Weiß", "Österreich", "DNF", "50", "68.5 m", "WHITE", "ok", "34,25"]]);
    expect(r.warnings).toEqual([]);
  });

  it("reads a CSV saved by a Hong Kong Excel: Big5, Chinese headers and cards, no contact details", async () => {
    // "姓名,國家,項目,AP,RP,牌,備註,分數,電話" and two rows, in Big5.
    const hex =
      "a96da657" + "2c" + "b0eaae61" + "2c" + "b6b5a5d8" + "2c41502c52502c" + "b550" + "2c" + "b3c6b5f9" + "2c" + "a4c0bcc6" + "2c" + "b971b8dc" + "0d0a" +
      "b3afa46aa4e5" + "2c" + "adbbb4e4" + "2c444e462c35302c3638" + "a6cc" + "2c" + "a5d5b550" + "2c6f6b2c33342c3931323334353637" + "0d0a";
    const bytes = Uint8Array.from(hex.match(/../g)!, (b) => parseInt(b, 16));
    const r = await readResults(new File([bytes], "results.csv"));
    expect(r.columns.map((c) => c.header)).toEqual(["姓名", "國家", "項目", "AP", "RP", "牌", "備註", "分數"]);
    expect(r.rows).toEqual([["陳大文", "香港", "DNF", "50", "68 m", "WHITE", "ok", "34"]]);
    expect(r.warnings).toEqual([]);
  });

  it("times typed as h:mm:ss, or given as text, read the same", () => {
    const sta = (ap: unknown, rp: unknown) => ["A B", "F", "CAN", "STA", ap, rp, "WHITE", "", ""];
    expect(cells([sta(typed(0, 1, 0), typed(0, 2, 59)), sta("1:45", "5'22")]).map((r) => r.slice(4, 6))).toEqual([
      ["1:00", "2:59"],
      ["1:45", "5:22"],
    ]);
  });

  it("finds the header under the Excel download's title lines, and leaves out its BREAK bars", () => {
    const r = read([
      ["Emerald Classic", null, null],
      ["Sun, Nov 1, 2026"],
      [],
      ["Diver Name", "Discipline", "AP", "RP"],
      ["Ana Reef", "DNF", "33", "60"],
      ["BREAK · 30 min · resumes 13:54", null, null, null],
      ["Bo Kelp", "DYN", "40", "70"],
    ])!;
    expect(r.rows.map((x) => x[0])).toEqual(["Ana Reef", "Bo Kelp"]);
    expect(r.rows[0]).toEqual(["Ana Reef", "DNF", "33", "60 m"]);
  });

  it("a DNS stays as typed; a value that isn't understood is printed as typed and pointed out", () => {
    const r = read([
      HEADER,
      ["Ana Reef", "F", "CAN", "STA", "1:00", "dns", "", "", ""],
      ["Bo Kelp", "M", "CHN", "DNF", "40", "50 yards", "w", "", "x"],
      ["Cy Tide", "M", "USA", "DYN", "40", "", "White", "", ""],
      ["", "", "", "", "", "128 m", "", "", ""],
    ])!;
    expect(r.rows.map((x) => [x[5], x[6]])).toEqual([["DNS", ""], ["50 yards", "WHITE"], ["", "WHITE"]]);
    expect(r.warnings.map((m) => text(m))).toEqual([
      "A row without a name was left out (128 m).",
      'Bo Kelp, DNF: RP "50 yards" isn\'t in meters. It\'s printed as typed.',
      "Cy Tide, DYN: RP is missing (card: WHITE).",
    ]);
  });

  it("keeps columns it doesn't know, joins first and last name, drops empty and contact columns", () => {
    const r = read([
      ["First name", "Last name", "Email", "Disc", "OT", "RP", "Rank", "Club"],
      ["Ana", "Reef", "ana@example.com", "FIM", typed(11, 45), "31.5", "", "Cove"],
    ])!;
    expect(r.type).toBe("DEPTH");
    expect(r.columns).toEqual([
      { id: "name", header: "Diver Name" },
      { id: "discipline", header: "Disc" },
      { id: "xOT", header: "OT" },
      { id: "rp", header: "RP" },
      { id: "xClub", header: "Club" },
    ]);
    expect(r.rows).toEqual([["Ana Reef", "FIM", "11:45", "31.5 m", "Cove"]]);
  });

  it("isn't triggered by sign-ups or a blank results form", () => {
    expect(findResults("f.csv", parseCsv("Name,Discipline,AP\nAna Reef,STA,1:00\n"))).toBeNull();
    expect(findResults("f.csv", parseCsv("Diver Name,Discipline,AP,RP,Card\nAna Reef,STA,1:00,,\n"))).toBeNull();
  });

  it("finds results in any sheet of a workbook, and in pasted cells", () => {
    const book = toWorkbook([
      { sheet: "Info", data: [["Name", "Discipline", "AP"], ["x", "STA", "1:00"]] },
      { sheet: "Results", data: filled },
    ]);
    expect(findResults("w.xlsx", book)?.rows).toHaveLength(5);
    expect(findResults("Pasted data", parsePasted("Diver Name\tDiscipline\tRP\nAna Reef\tSTA\t2:59"))?.rows).toEqual([["Ana Reef", "STA", "2:59"]]);
  });
});

describe("remarks", () => {
  it("print exactly as written, whatever the card, without a warning", () => {
    const remarks = ["Pull", "DQ-SP;  see 1.23456", "dqtuch", "judges' decision, see protest", ""];
    const r = read([["Diver Name", "DISP", "RP", "Result", "Remark"], ...remarks.map((x) => ["Ana Reef", "DNF", 50, "RED", x])])!;
    expect(r.rows.map((x) => x[4])).toEqual(remarks);
    expect(r.warnings).toEqual([]);
  });

  it("can be typed in: any text, on that row only", () => {
    const r = read([
      ["Diver Name", "DISP", "RP", "Result", "Remark", "Points"],
      ["Ana Reef", "DNF", 50, "RED", "dqsp", 0],
      ["Bo Kelp", "DYN", 60, "WHITE", "ok", 30],
    ])!;
    const edited = setRemark(r, 0, "  Mask off late, video reviewed ");
    expect(edited.rows).toEqual([["Ana Reef", "DNF", "50 m", "RED", "Mask off late, video reviewed", "0"], r.rows[1]]);
    expect(setRemark(edited, 0, "").rows[0][4]).toBe("");
    expect(setRemark(r, 0, "dqsp")).toBe(r);
    expect(setRemark(r, 9, "x")).toBe(r);
  });

  it("get a column after the card when the file has none", () => {
    const r = read([
      ["Diver Name", "DISP", "RP", "Result", "Points"],
      ["Ana Reef", "DNF", 50, "RED", 0],
      ["Bo Kelp", "DYN", 60, "WHITE", 30],
    ])!;
    expect(setRemark(r, 0, " ")).toBe(r);
    const t = resultsTable(setRemark(r, 1, "ok"), { showStartNumber: false });
    expect(t.header).toEqual(["Diver Name", "DISP", "RP", "Result", "Remark", "Points"]);
    expect(t.rows[0]).toMatchObject({ cells: ["Ana Reef", "DNF", "50 m", "RED", "", "0"] });
    expect(t.rows[1]).toMatchObject({ cells: ["Bo Kelp", "DYN", "60 m", "WHITE", "ok", "30"] });
  });
});

describe("readResults", () => {
  /** What the app says about the file. */
  const problem = async (name: string, content: string) => {
    const e: unknown = await readResults(new File([content], name)).catch((x: unknown) => x);
    return e instanceof UserError ? text(e.msg) : e;
  };

  it("says what's wrong with a file that has no results", async () => {
    expect(await problem("a.pdf", "x")).toBe("This isn't a CSV or Excel file.");
    expect(await problem("a.csv", "Diver Name,Discipline,RP\nAna Reef,STA,\n")).toContain("The RP column is empty.");
    expect(await problem("a.csv", "Diver Name,Discipline,Depth\nAna Reef,FIM,30\n")).toContain("there's no column named “RP”.");
    expect(await problem("a.csv", "Diver Name,RP\nAna Reef,30\n")).toContain("there's no column named “Discipline”.");
    expect(await problem("a.csv", "Diver Name,AP\nAna Reef,30\n")).toContain("there's no column named “Discipline” or “RP”.");
  });
});

describe("resultsTable", () => {
  const r = read(filled)!;

  it("fills the Results sheet under its own headings, with the sheet's column choices", () => {
    expect(resultColumns(r).map((c) => c.header)).toEqual(["#", "Diver Name", "Gender", "Country", "DISP", "AP", "RP", "Result", "Remark", "Points"]);
    const t = resultsTable(r, { showStartNumber: true, columns: { gender: { hidden: true }, points: { label: "Pts" } } });
    expect(t.header).toEqual(["#", "Diver Name", "Country", "DISP", "AP", "RP", "Result", "Remark", "Pts"]);
    // Countries and remarks as the file has them.
    expect(t.rows[4]).toMatchObject({ kind: "START", cells: ["5", "Bo Kelp", "China", "DYNB", "40", "101 m", "RED", "dqsp,dqother", "0"] });
    expect(t.blank.some(Boolean)).toBe(false);
  });

  it("its CSV reads back as the same results", () => {
    const csv = toCsv(resultsTable(r, { showStartNumber: false }));
    expect(csv).toContain("Diver Name,Gender,Country,DISP,AP,RP,Result,Remark,Points");
    expect(findResults("again.csv", parseCsv(csv))!.rows).toEqual(r.rows);
  });
});

describe("suggestResultsName", () => {
  it.each([
    // The Results download of an unnamed event: dashes for spaces, cut at 60 characters.
    ["11012026---Announcements-Cove-City-Challenge---Pool-Respo-results.xlsx", "Cove City Challenge Pool"],
    ["Cove-Classic-results (1).csv", "Cove Classic"],
    ["Cove Classic Results.xlsx", "Cove Classic"],
    ["results.csv", ""],
  ])("%s → %s", (file, name) => expect(suggestResultsName(file)).toBe(name));
});
