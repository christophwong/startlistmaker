import fs from "node:fs";
import { expect, test, type Page } from "@playwright/test";

// The visit counter's host (STATS_ORIGIN in vite.config.ts).
const STATS_ORIGIN = "https://stats.startlistmaker.online";

/**
 * Runs against the production build (vite preview) with the CSP in place.
 * Every test also checks that the page made no request outside its own
 * origin and logged no errors (CSP violations are console errors).
 */

const isMobile = (page: Page) => (page.viewportSize()?.width ?? 1280) < 768;

// The header keeps Help, the theme and the session menu in a menu on a phone.
async function openMenu(page: Page, desktop: "session" | null) {
  if (isMobile(page)) await page.getByRole("button", { name: "Menu" }).click();
  else if (desktop) await page.getByRole("button", { name: /^(Temporary session|Saved on this device)/ }).click();
}

async function clearAllData(page: Page) {
  await openMenu(page, "session");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Clear all data" }).click();
}

async function goToTab(page: Page, name: "Start list" | "Athletes" | "Print & export") {
  await page.getByRole("navigation", { name: "Workspace" }).getByRole("button", { name, exact: true }).click();
}

const paste = async (page: Page, cells: string) => {
  await page.getByRole("button", { name: "Paste from Sheets" }).click();
  await page.getByLabel("Pasted cells").fill(cells);
  await page.getByRole("button", { name: "Read pasted data" }).click();
};

// An error a test causes on purpose; the console checks ignore it.
const TEST_CRASH = "Test crash";

test.beforeEach(async ({ page, baseURL }) => {
  const external: string[] = [];
  const errors: string[] = [];
  page.on("request", (r) => {
    // mailto: (the feedback link) opens the mail app; it isn't a network request.
    if (!/^(blob|data|mailto):/.test(r.url()) && !r.url().startsWith(baseURL!)) external.push(r.url());
  });
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  (page as Page & { checks?: () => void }).checks = () => {
    expect(external, "requests outside the site").toEqual([]);
    expect(errors.filter((e) => !e.includes("https://example.com") && !e.includes(TEST_CRASH)), "console errors").toEqual([]);
  };
});

test.afterEach(async ({ page }) => {
  (page as Page & { checks?: () => void }).checks?.();
});

test("has a strict CSP and no inline scripts", async ({ page }) => {
  await page.goto("/");
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content");
  expect(csp).toContain(`connect-src ${STATS_ORIGIN};`);
  expect(csp).toContain("script-src 'self';");
  expect(await page.locator("script:not([src])").count()).toBe(0);
  // fetch anywhere else is blocked by the CSP. (The blocked request is the
  // one console error the checks ignore.)
  const blocked = await page.evaluate(() => fetch("https://example.com").then(() => false, () => true));
  expect(blocked).toBe(true);
});

test("visit counter: count.js from our origin, sends only the page to the stats host", async ({ page }) => {
  await page.goto("/");
  const src = await page.locator("script[data-goatcounter]").evaluate((s) => (s as HTMLScriptElement).src);
  expect(new URL(src).origin).toBe(new URL(page.url()).origin);
  await page.waitForFunction(() => typeof (window as { goatcounter?: { count?: unknown } }).goatcounter?.count === "function");
  // On localhost count.js doesn't send (the beforeEach check would fail if it
  // did), so check the URL it would send to instead.
  const url = await page.evaluate(() => (window as unknown as { goatcounter: { url: () => string } }).goatcounter.url());
  const sent = new URL(url);
  expect(sent.origin + sent.pathname).toBe(`${STATS_ORIGIN}/count`);
  // b is count.js's bot flag (set under Playwright, since navigator.webdriver is true).
  expect([...sent.searchParams.keys()].sort()).toEqual(["b", "p", "rnd", "s", "t"]);
  expect(sent.searchParams.get("p")).toBe("/");
});

test("demo: sample depth list → finalize → CSV download; PDF is through Print", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Depth demo" }).click();
  // Defaults: depth, 2 days.
  await page.getByRole("dialog", { name: "Try a demo" }).getByRole("button", { name: "Open the demo" }).click();
  await expect(page.getByRole("heading", { name: "Start list" })).toBeVisible();
  await expect(page.getByText(/This is a demo with made-up athletes/)).toBeVisible();
  await expect(page.getByText(/^\d+ starts · \d+ disciplines · OT \d+:\d\d–\d+:\d\d$/)).toBeVisible();

  await goToTab(page, "Print & export");
  await expect(page.getByText("Sample Depth Challenge · Day 1")).toBeVisible();
  await expect(page.locator(".print-area tbody tr").first()).toBeVisible();

  const csv = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download CSV" }).click();
  const csvFile = await (await csv).path();
  const text = fs.readFileSync(csvFile, "utf8");
  expect(text).toContain("Diver Name,Gender,Country,Discipline,AP,Time,OT,WT,Check-in");
  expect(text.split("\n").length).toBeGreaterThan(10);

  // The jsPDF download garbled names outside Latin-1; the browser's print dialog makes the PDF.
  await expect(page.getByRole("button", { name: "Print / Save as PDF" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Download PDF" })).toHaveCount(0);
});

test("judge and results sheets: blank forms from the same list, with their own downloads", async ({ page }) => {
  await page.goto("/#demo-pool");
  await goToTab(page, "Print & export");
  const sheet = page.locator(".print-area");
  const names = async () => sheet.locator("tbody td:first-child").allTextContents();
  const athleteNames = await names();

  await page.getByText("Judge", { exact: true }).click();
  await expect(sheet.locator("thead th")).toHaveText(["Diver Name", "Sex", "Country", "Disc", "AP", "OT", "Lane", "RP", "RESULT", "Remarks", "Points", "Judge"]);
  await expect(page.getByText(/RESULT = card/)).toBeVisible();
  // Same starts in the same order; a header row comes back after each break.
  expect((await names()).filter((n) => !n.startsWith("BREAK") && n !== "Diver Name")).toEqual(athleteNames.filter((n) => !n.startsWith("BREAK")));
  const breaks = await sheet.locator("tbody td", { hasText: /^BREAK/ }).count();
  await expect(sheet.locator("tbody th", { hasText: "Diver Name" })).toHaveCount(breaks);
  await expect(page.getByRole("checkbox", { name: "Show WT" })).toHaveCount(0);

  const csv = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download CSV" }).click();
  const judgeCsv = await csv;
  expect(judgeCsv.suggestedFilename()).toMatch(/-judge\.csv$/);
  expect(fs.readFileSync(await judgeCsv.path(), "utf8")).toContain("Diver Name,Sex,Country,Disc,AP,OT,Lane,RP,RESULT,Remarks,Points,Judge");

  await page.getByText("Results", { exact: true }).click();
  await expect(sheet.locator("thead th")).toHaveText(["Diver Name", "Gender", "Country", "DISP", "AP", "RP", "Result", "Remark", "Points", "Rank"]);
  // Stays on the picked sheet after a reload.
  await page.reload();
  await expect(sheet.locator("thead th").last()).toHaveText("Rank");
});

test("sheet columns: rename and hide per sheet, in the preview, the CSV and after a reload", async ({ page }) => {
  await page.goto("/#demo-pool");
  await goToTab(page, "Print & export");
  const sheet = page.locator(".print-area");
  await page.getByText("Results", { exact: true }).click();
  await page.getByLabel("Header for RP").fill("Reached");
  await page.getByLabel("Show Rank").uncheck();
  await page.getByLabel("Show #").check();
  await expect(sheet.locator("thead th")).toHaveText(["#", "Diver Name", "Gender", "Country", "DISP", "AP", "Reached", "Result", "Remark", "Points"]);

  const csv = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download CSV" }).click();
  expect(fs.readFileSync(await (await csv).path(), "utf8")).toMatch(/#,Diver Name,Gender,Country,DISP,AP,Reached,Result,Remark,Points\r?\n/);

  // Each sheet has its own: the athlete sheet is unchanged apart from #, which every sheet shares.
  await page.getByText("Athlete", { exact: true }).click();
  await expect(sheet.locator("thead th").nth(1)).toHaveText("Diver Name");
  await page.reload();
  await page.getByText("Results", { exact: true }).click();
  await expect(sheet.locator("thead th").last()).toHaveText("Points");
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(sheet.locator("thead th")).toHaveText(["Diver Name", "Gender", "Country", "DISP", "AP", "RP", "Result", "Remark", "Points", "Rank"]);
});

test("safety sheet: set names by selecting starts, then print the schedule", async ({ page, isMobile }) => {
  await page.goto("/#demo-pool");
  await goToTab(page, "Print & export");
  await page.getByText("Safety", { exact: true }).click();
  await page.getByRole("button", { name: /Set judge & safety names/ }).click();
  await expect(page.getByRole("heading", { name: /Judge & safety names/ })).toBeVisible();

  // Lane 2 after the break: two chips, one apply.
  await page.getByRole("button", { name: "After break" }).click();
  await page.getByRole("button", { name: "Lane 2" }).click();
  const bar = page.getByRole("form", { name: "Set names on the selected starts" });
  await expect(bar.getByText(/^\d+ starts selected$/)).toBeVisible();
  const picked = Number((await bar.getByText(/starts selected/).textContent())!.split(" ")[0]);
  await bar.getByLabel("Safety").fill("Robin");
  await bar.getByLabel("Deck").fill("Kai");
  await bar.getByRole("button", { name: "Apply" }).click();
  const applied = page.getByRole("status").filter({ hasText: /Names set on/ });
  await expect(applied).toHaveText(new RegExp(`Names set on ${picked} starts`));

  // Undo takes it back; apply again.
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(applied).toHaveCount(0);
  await bar.getByLabel("Safety").fill("Robin");
  await bar.getByRole("button", { name: "Apply" }).click();

  if (!isMobile) {
    // One-off: edit a single judge cell in place.
    await page.getByLabel(/^Judge, 9:00 Lane 1$/).fill("Jo & Ana");
    await page.getByLabel(/^Judge, 9:00 Lane 1$/).press("Enter");
  }
  await page.getByRole("button", { name: "Add warm-up rows for the safety sheet" }).click();

  await page.getByRole("button", { name: "Safety sheet" }).click();
  const sheet = page.locator(".print-area");
  await expect(sheet.locator("thead th")).toHaveText(["Diver Name", "Sex", "Disc", "AP", "OT", "WT", "Lane", "Deck", "Warm Up", "Lane 1", "Lane 2", "Lane 3", "Judge"]);
  await expect(sheet.locator("tbody td", { hasText: /^Robin$/ })).toHaveCount(picked);
  await expect(sheet.locator("tbody td", { hasText: "STA WARM UP" })).toBeVisible();
  if (!isMobile) await expect(sheet.locator("tbody td", { hasText: /^Jo & Ana$/ })).toHaveCount(1);
  await expect(page.getByText(/Names set on \d+ of \d+ starts/)).toBeVisible();

  const csv = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download CSV" }).click();
  const file = await csv;
  expect(file.suggestedFilename()).toMatch(/-safety\.csv$/);
  expect(fs.readFileSync(await file.path(), "utf8")).toContain("STA WARM UP · 8:15");
});

test("a two-day form: a list per day, both days read in Columns", async ({ page }) => {
  await page.goto("/#demo");
  const tabs = page.getByRole("tablist", { name: "Competition day" });
  const day1 = tabs.getByRole("tab", { name: /Day 1/ });
  const day2 = tabs.getByRole("tab", { name: /Day 2/ });
  await expect(day1).toHaveAttribute("aria-selected", "true");
  const firstOt = page.getByRole("tabpanel").getByText(/^\d+:\d\d$/).first();
  const day1Ot = await firstOt.textContent();

  // Day 2 has its own list, settings and date (edited in the header); Day 1's come back unchanged.
  await day2.click();
  await expect(day2).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("heading", { name: /Start list.*Day 2/ })).toBeVisible();
  await expect(page.getByLabel("Date of Day 2")).toHaveValue("2026-09-06");
  await day1.focus();
  await page.keyboard.press("ArrowRight");
  await expect(day1).toHaveAttribute("aria-selected", "true");
  await expect(firstOt).toHaveText(day1Ot!);

  // Columns, a panel over the list, reads both days at once.
  await page.getByRole("button", { name: /^Columns/ }).click();
  const columns = page.getByRole("dialog", { name: "Columns" });
  await expect(columns.getByText(/start list for each day/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(columns).toBeHidden();

  // Athletes: one day's start columns at a time.
  await goToTab(page, "Athletes");
  await expect(page.getByRole("columnheader", { name: "Day 1" })).toBeVisible();
  await day2.click();
  await expect(page.getByRole("columnheader", { name: "Day 2" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Day 1" })).toHaveCount(0);

  // Print & export names the day on the sheet.
  await goToTab(page, "Print & export");
  await expect(page.locator(".print-area").getByText("Sample Depth Challenge · Day 2")).toBeVisible();
});

test("#demo-pool link opens the pool sample with lanes", async ({ page }) => {
  await page.goto("/#demo-pool");
  await expect(page.getByRole("heading", { name: "Start list" })).toBeVisible();
  if (!isMobile(page)) await expect(page.getByRole("columnheader", { name: "Lane" })).toBeVisible();
  await expect(page.getByText("BREAK", { exact: true }).filter({ visible: true }).first()).toBeVisible();
});

test("upload goes straight to the start list; an athlete added by hand waits in the tray; sort with Undo", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Google Forms export file").setInputFiles("tests/fixtures/ecac-depth-day1.csv");
  await expect(page.getByRole("heading", { name: "Start list" })).toBeVisible();
  await expect(page.getByText(/^18 starts · \d+ disciplines · OT /)).toBeVisible();
  await expect(page.getByText(/^Read 18 rows: 18 athletes/)).toBeVisible();
  // Depth from the disciplines. The form has no emergency-contact question, which isn't worth a warning.
  await expect(page.getByText(/18 athletes · Depth \(from /)).toBeVisible();
  await expect(page.getByText(/^All athletes:/)).toHaveCount(0);
  await expect(page.getByLabel("Event name")).not.toHaveValue("");

  // Add an athlete by hand: not on the list until placed.
  await goToTab(page, "Athletes");
  await page.getByRole("button", { name: "+ Add athlete" }).click();
  const scope = page.locator("table tbody tr").filter({ has: page.locator('input[aria-label="First name"]') }).last();
  await expect(scope.getByLabel("First name")).toBeFocused();
  await scope.getByLabel("First name").fill("Test");
  await scope.getByLabel("Last name").fill("Diver");
  await scope.getByLabel("Email, Test Diver").fill("test.diver@example.com");
  await scope.getByLabel(/Start 1 discipline/).selectOption("CWT");
  await scope.getByLabel(/Start 1 AP/).fill("33");

  await page.getByRole("button", { name: "1 not on the list" }).click();
  const tray = page.locator("#not-on-list");
  await expect(tray.getByText("Ready to add.")).toBeVisible();
  await tray.getByRole("button", { name: "Add to list" }).click();
  await expect(page.getByText(/^Test Diver added at #\d+, OT \d+:\d\d\.$/)).toBeVisible();
  await expect(tray).toHaveCount(0);
  await expect(page.getByText(/^19 starts/)).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText(/^18 of 19 starts on the list/)).toBeVisible();
  await tray.getByRole("button", { name: "Add to list" }).click();
  await expect(page.getByText("Test Diver").filter({ visible: true }).first()).toBeVisible();

  // Move the first start down one place (on a phone, from the start's move menu).
  if (isMobile(page)) await page.getByRole("button", { name: /^Move / }).first().click();
  const firstMove = page.getByRole("button", { name: "Move down" }).filter({ visible: true }).first();
  await firstMove.click();

  if (!isMobile(page)) {
    // Sort by name after a manual move: no question first, Undo after.
    const header = page.getByRole("button", { name: "Athlete", exact: true });
    const names = () => page.locator("tbody tr[draggable=true] td:nth-child(4)").allInnerTexts();
    const moved = await names();
    await header.click();
    await expect(page.getByRole("columnheader", { name: /Athlete/ })).toHaveAttribute("aria-sort", "ascending");
    const asc = await names();
    await header.click();
    await expect(page.getByRole("columnheader", { name: /Athlete/ })).toHaveAttribute("aria-sort", "descending");
    expect(await names()).toEqual([...asc].reverse());
    await page.getByRole("button", { name: "Undo" }).click();
    await page.getByRole("button", { name: "Undo" }).click();
    expect(await names()).toEqual(moved);
  }
});

test("Columns: a changed column re-reads the file and rebuilds the list, keeping athlete edits", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Google Forms export file").setInputFiles("tests/fixtures/ecac-depth-day1.csv");
  await goToTab(page, "Athletes");
  await page.getByRole("button", { name: "+ Add athlete" }).click();
  await page.getByLabel("First name").filter({ visible: true }).last().fill("Kept");
  const kept = () => page.locator('input[aria-label="First name"]:visible[value="Kept"]');
  await expect(kept()).toHaveCount(1);

  await page.getByRole("button", { name: /^Columns/ }).click();
  const columns = page.getByRole("dialog", { name: "Columns" });
  await columns.getByLabel("Use Country as").selectOption("");
  await page.keyboard.press("Escape");
  await expect(columns).toBeHidden();
  await expect(kept()).toHaveCount(1);
  await goToTab(page, "Start list");
  await expect(page.getByText(/^18 starts/)).toBeVisible();
  // Undo puts the column back.
  await page.getByRole("button", { name: "Undo" }).click();
  await page.getByRole("button", { name: /^Columns/ }).click();
  await expect(columns.getByLabel("Use Country as")).toHaveValue("country");
});

test("paste from Google Sheets: the list is built straight away", async ({ page }) => {
  await page.goto("/");
  await paste(page, "Name\tGender\tDiscipline\tAnnounced Performance (AP)\tDive Time\nAna Lima\tFemale\tCWT\t30\t1:10\nBo Chen\tMale\tFIM\t40\t1:30\n");
  await expect(page.getByText(/^2 starts · \d+ discipline/)).toBeVisible();
});

test("a row with a problem waits in the tray, and is fixed and added from there", async ({ page }) => {
  await page.goto("/");
  await paste(page, "Name\tGender\tDiscipline\tAnnounced Performance (AP)\nAna Lima\tFemale\tCWT\t30\nBo Chen\tMale\tFIM\t\nCy Park\tMale\tCWT\t25\n");
  await expect(page.getByText(/^2 starts/)).toBeVisible();
  // What every athlete lacks (the form has no dive-time question) is said once, above the list.
  await expect(page.getByText(/All athletes: .*dive time is missing/)).toBeVisible();
  const tray = page.locator("#not-on-list");
  await expect(tray.getByRole("heading", { name: "1 athlete isn't on the list yet" })).toBeVisible();
  await expect(tray.getByText(/AP is missing/)).toBeVisible();
  const add = tray.getByRole("button", { name: "Add to list" });
  await expect(add).toBeDisabled();
  await tray.getByLabel(/AP for Bo Chen/).fill("40");
  await add.click();
  await expect(page.getByText(/^3 starts/)).toBeVisible();
  await expect(tray).toHaveCount(0);
});

test("a required column the file doesn't name is asked for above the list", async ({ page }) => {
  await page.goto("/");
  await paste(page, "Name\tGender\tDiscipline\tTarget\nAna Lima\tFemale\tCWT\t30\nBo Chen\tMale\tFIM\t40\n");
  await expect(page.getByRole("heading", { name: "Which column has this?" })).toBeVisible();
  // Each column is offered with its first answers.
  await page.getByRole("combobox", { name: "AP" }).selectOption({ label: "Target — 30, 40" });
  await page.getByRole("button", { name: "Build the start list" }).click();
  await expect(page.getByText(/^2 starts/)).toBeVisible();
});

test("Excel export, and a saved project reopens where it left off", async ({ page }) => {
  await page.goto("/#demo-pool");
  await goToTab(page, "Print & export");

  const xlsx = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download Excel" }).click();
  const x = await xlsx;
  expect(x.suggestedFilename()).toBe("Sample-Pool-Classic.xlsx");
  expect(fs.readFileSync(await x.path()).subarray(0, 2).toString()).toBe("PK"); // a zip

  // Save project is in the header on every tab too; this is the one beside the exports.
  const json = page.waitForEvent("download");
  await page.locator("main").getByRole("button", { name: "Save project" }).click();
  const projectPath = await (await json).path();

  await clearAllData(page);
  await page.getByLabel("Google Forms export file").setInputFiles({
    name: "event.startlist.json",
    mimeType: "application/json",
    buffer: fs.readFileSync(projectPath),
  });
  await expect(page.getByRole("heading", { name: "Start list", exact: true })).toBeVisible();
  await expect(page.getByText(/^41 starts · \d+ discipline/)).toBeVisible();

  // The Excel reader runs under the CSP too (it unzips without a worker; worker-src is 'none').
  await page.getByRole("button", { name: "Start List Maker" }).click();
  await page.getByLabel("Google Forms export file").setInputFiles({
    name: "start-list.xlsx",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: fs.readFileSync(await x.path()),
  });
  await expect(page.getByTitle("start-list.xlsx")).toBeVisible();
});

/** A PNG drawn in the page, so no binary fixtures are needed. */
async function png(page: Page, width: number, height: number, color: string) {
  const b64 = await page.evaluate(
    ([w, h, c]) => {
      const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = c as string;
      ctx.fillRect(0, 0, w as number, h as number);
      return canvas.toDataURL("image/png").split(",")[1];
    },
    [width, height, color] as const,
  );
  return Buffer.from(b64, "base64");
}

test("logos: header and sponsors on the sheet and in a saved project", async ({ page }) => {
  // Pool, for the yards → meters guide.
  await page.goto("/#demo-pool");
  await goToTab(page, "Print & export");

  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="100"><rect width="300" height="100" fill="#1e40af"/></svg>';
  await page.locator("label", { hasText: "+ Header logo" }).locator("input").setInputFiles([
    { name: "competition.png", mimeType: "image/png", buffer: await png(page, 400, 400, "#15803d") },
    { name: "aida.svg", mimeType: "image/svg+xml", buffer: Buffer.from(svg) },
  ]);
  await page.locator("label", { hasText: "+ Sponsor logos" }).locator("input").setInputFiles([
    { name: "sponsor-a.png", mimeType: "image/png", buffer: await png(page, 500, 200, "#0e7490") },
    { name: "sponsor-b.png", mimeType: "image/png", buffer: await png(page, 200, 200, "#7c3aed") },
    { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("not an image") },
  ]);
  await expect(page.getByRole("alert")).toContainText("notes.txt: use a PNG, JPEG, WebP, GIF or SVG image.");
  await expect(page.getByLabel("Place of competition.png")).toHaveValue("HEADER_LEFT");
  await expect(page.getByLabel("Place of aida.svg")).toHaveValue("HEADER_RIGHT");

  // The preview (also what prints): both header logos beside the title, sponsors after the list.
  const sheet = page.locator(".print-area");
  await expect(sheet.locator("header img")).toHaveCount(2);
  const sponsors = sheet.getByLabel("Sponsors").locator("img");
  await expect(sponsors).toHaveCount(2);
  await expect(sheet.locator("header img").nth(1)).toHaveAttribute("src", /^data:image\/png;base64,/);

  // Reorder and resize: sponsor-b goes first and grows.
  const widthOf = async (i: number) => Number(await sponsors.nth(i).getAttribute("width"));
  const before = await widthOf(1);
  await page.getByRole("button", { name: "Move sponsor-b.png left" }).click();
  await page.getByLabel("Size of sponsor-b.png").fill("150");
  expect(await widthOf(0)).toBeGreaterThan(before);

  // Per sheet: the judge sheet has no sponsors by default; AIDA comes off it, a sponsor goes on.
  await page.getByText("Judge", { exact: true }).click();
  await expect(sheet.getByLabel("Sponsors")).toHaveCount(0);

  // The yards → meters guide, beside the title on the judge sheet only.
  await page.getByLabel("Yards → meters guide").check();
  const guide = sheet.getByRole("table", { name: "Yards to meters" });
  await expect(guide.locator("td").first()).toHaveText("25");
  await expect(sheet.locator("header").getByRole("table", { name: "Yards to meters" })).toBeVisible();
  await page.getByLabel("Up to").fill("100");
  await expect(guide.locator("td")).toHaveText(["25", "22.86", "50", "45.72", "75", "68.58", "100", "91.44"]);
  await page.getByRole("radio", { name: "After the list" }).check({ force: true });
  await expect(sheet.locator("header").getByRole("table", { name: "Yards to meters" })).toHaveCount(0);
  await expect(guide).toBeVisible();
  await page.getByLabel("On judge sheet: aida.svg").uncheck();
  await page.getByLabel("On judge sheet: sponsor-a.png").check();
  await expect(sheet.locator("header img")).toHaveCount(1);
  await expect(sheet.getByLabel("Sponsors").locator("img")).toHaveCount(1);
  await page.getByText("Athlete", { exact: true }).click();
  await expect(sheet.locator("header img")).toHaveCount(2);
  await expect(guide).toHaveCount(0);

  // Under the title: a row of its own above the list.
  await page.getByLabel("Place of sponsor-a.png").selectOption("TOP");
  await expect(sheet.getByLabel("Logos under the title").locator("img")).toHaveCount(1);
  await page.getByLabel("Place of sponsor-a.png").selectOption("SPONSORS");

  // A saved project brings the logos back, in order.
  const json = page.waitForEvent("download");
  await page.locator("main").getByRole("button", { name: "Save project" }).click();
  const projectPath = await (await json).path();
  await clearAllData(page);
  // This time through "Open a project" (the upload box takes projects too, above).
  await page.getByLabel("Project file (.json)").setInputFiles({
    name: "event.startlist.json",
    mimeType: "application/json",
    buffer: fs.readFileSync(projectPath),
  });
  await goToTab(page, "Print & export");
  await expect(page.getByLabel("Size of sponsor-b.png")).toHaveValue("150");
  await expect(page.getByRole("button", { name: "Move sponsor-b.png left" })).toBeDisabled();
  await expect(sheet.locator("header img")).toHaveCount(2);
  await expect(sponsors).toHaveCount(2);

  // Remove asks first, since it takes the logo off every sheet; cancelling keeps it.
  let message = "";
  page.once("dialog", (d) => ((message = d.message()), d.dismiss()));
  await page.getByRole("button", { name: "Remove sponsor-b.png" }).click();
  expect(message).toBe(
    "Remove sponsor-b.png from every sheet? To hide it on this one only, untick “On athlete sheet” instead.",
  );
  await expect(sponsors).toHaveCount(2);
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Remove sponsor-b.png" }).click();
  await expect(sponsors).toHaveCount(1);
});

const RESULTS_CSV = `Diver Name,Gender,Country,Discipline,AP,RP,Card,Notes,Points
Ana Reef,F,Canada,STA,1:00,2:59,WHITE,ok,35.8
Bo Kelp,M,China,STA,0:01,3:52,WHITE,ok,46.4
Ana Reef,F,Canada,DNF,33,125 m,WHITE,ok,62.5
Bo Kelp,M,China,DYNB,40,101 m,RED,"dqsp,dqother",0
`;
const resultsFile = { name: "Cove-Classic-results.csv", mimeType: "text/csv", buffer: Buffer.from(RESULTS_CSV) };

test("after the event: upload results from the home page; they print like the start list, with the remembered logos", async ({ page }) => {
  // Before the event: a start list with a logo, in a tab that's then closed.
  await page.goto("/#demo-pool");
  await goToTab(page, "Print & export");
  await page.locator("label", { hasText: "+ Header logo" }).locator("input").setInputFiles([
    { name: "competition.png", mimeType: "image/png", buffer: await png(page, 400, 400, "#15803d") },
  ]);
  await page.getByLabel("Size of competition.png").fill("150");
  await expect(page.locator(".print-area header img")).toHaveCount(1);
  await page.evaluate(() => sessionStorage.clear());
  await page.goto("about:blank");

  await page.goto("/");
  // Only the logo is left of it.
  await expect(page.getByRole("heading", { name: /From Google Form to official start list/ })).toBeVisible();
  await page.getByLabel("Results file").setInputFiles(resultsFile);

  const sheet = page.locator(".print-area");
  await expect(page.getByLabel("Event name")).toHaveValue("Cove Classic");
  await expect(sheet.locator("thead th")).toHaveText(["Diver Name", "Gender", "Country", "DISP", "AP", "RP", "Result", "Remark", "Points"]);
  await expect(sheet.locator("tbody tr")).toHaveCount(4);
  await expect(sheet.locator("tbody tr").nth(2).locator("td")).toHaveText(["Ana Reef", "F", "Canada", "DNF", "33", "125 m", "WHITE", "ok", "62.5"]);
  await expect(sheet.locator("tbody tr").nth(3).locator("td").nth(7)).toHaveText("dqsp,dqother");
  await expect(sheet.locator("header img")).toHaveCount(1);
  await expect(page.getByLabel("Size of competition.png")).toHaveValue("150");
  await expect(page.getByRole("navigation", { name: "Workspace" }).getByRole("button", { name: "Start list" })).toBeDisabled();

  await page.getByRole("checkbox", { name: "Show Gender" }).uncheck();
  await expect(sheet.locator("thead th")).toHaveCount(8);

  const csv = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download CSV" }).click();
  const download = await csv;
  expect(download.suggestedFilename()).toBe("Cove-Classic-results.csv");
  expect(fs.readFileSync(await download.path(), "utf8")).toContain("Ana Reef,Canada,STA,1:00,2:59,WHITE,ok,35.8");

  await page.reload();
  await expect(sheet.locator("tbody tr")).toHaveCount(4);
  await clearAllData(page);
  expect(await page.evaluate(() => [sessionStorage.length, localStorage.length])).toEqual([0, 0]);
});

test("results: type a custom remark or a common code; it prints as written and can be undone", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Results file").setInputFiles(resultsFile);
  const remark = (row: number) => page.locator(".print-area tbody tr").nth(row).locator("td").nth(7);
  const editor = page.getByRole("dialog", { name: "Edit remarks" });

  await page.getByRole("button", { name: "Edit remarks", exact: true }).click();
  await expect(editor.getByLabel(/^Remark for /)).toHaveCount(4);
  await editor.getByLabel("Remark for Ana Reef, STA").fill("Mask off late; video reviewed");
  await editor.getByLabel("Remark for Ana Reef, STA").press("Enter");
  await expect(remark(0)).toHaveText("Mask off late; video reviewed");
  // Closing with Escape keeps what was just typed.
  await editor.getByLabel("Remark for Bo Kelp, DYNB").fill("dqbo");
  await page.keyboard.press("Escape");
  await expect(editor).toBeHidden();
  await expect(remark(3)).toHaveText("dqbo");
  await expect(page.getByText(/to check in the results file/)).toHaveCount(0);

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(remark(3)).toHaveText("dqsp,dqother");
  await page.reload();
  await expect(remark(0)).toHaveText("Mask off late; video reviewed");
});

test("results beside a start list: the filled-in Excel download comes back on the Results sheet, and the blank form returns", async ({ page }) => {
  await page.goto("/");
  await paste(page, "Name\tDiscipline\tAP\nAna Reef\tDNF\t33\nBo Kelp\tDYNB\t40");
  await goToTab(page, "Print & export");
  await page.getByText("Results", { exact: true }).click();
  const sheet = page.locator(".print-area");
  const upload = page.getByLabel("Upload filled-in results");

  // The form uploaded before anything was filled in.
  const blank = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download Excel" }).click();
  const buffer = fs.readFileSync(await (await blank).path());
  await upload.setInputFiles({ name: "r.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer });
  await expect(page.getByRole("alert")).toContainText("The RP column is empty.");

  await upload.setInputFiles({ ...resultsFile, buffer: Buffer.from("Diver Name,Discipline,AP,RP\nAna Reef,DNF,33,50\nBo Kelp,DYNB,40,\n") });
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(sheet.locator("tbody tr").first().locator("td").nth(3)).toHaveText("50 m");
  await expect(page.getByText("Bo Kelp, DYNB: RP is missing.")).toBeVisible();

  await page.getByRole("button", { name: "Back to the blank form" }).click();
  await expect(sheet.locator("thead th").last()).toHaveText("Rank");
  await goToTab(page, "Start list");
  await expect(page.getByText(/^2 starts/)).toBeVisible();
});

test("drag a start onto another row to move it", async ({ page }) => {
  test.skip(isMobile(page), "drag and drop is the desktop table; mobile uses ↑ ↓ and position numbers");
  await page.goto("/#demo");
  const rows = page.locator("tbody tr[draggable=true]");
  const athlete = (n: number) => rows.nth(n).locator("td").nth(3);
  const first = await athlete(0).innerText();
  await rows.nth(0).dragTo(rows.nth(3));
  await expect(athlete(3)).toHaveText(first);
});

test("work survives a reload in the same tab, and Clear all data removes it", async ({ page }) => {
  await page.goto("/#demo");
  await expect(page.getByRole("heading", { name: "Start list" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Start list" })).toBeVisible();
  await clearAllData(page);
  await expect(page.getByRole("heading", { name: /From Google Form to official start list/ })).toBeVisible();
  const stored = await page.evaluate(() => [sessionStorage.length, localStorage.length]);
  expect(stored).toEqual([0, 0]);
});

test("start list: row actions stay in view when the table scrolls sideways", async ({ page }) => {
  test.skip(isMobile(page), "the phone list is cards, with a move menu on each");
  // 1024: the settings column is beside a narrow list, and the pool lanes make the table overflow.
  await page.setViewportSize({ width: 1024, height: 800 });
  await page.goto("/#demo-pool");
  // The start list's table, not the home page's example table shown while the sample loads.
  const table = page.locator("table:has([data-start])");
  await expect(table).toBeVisible();
  const box = table.locator("..");
  const overflow = await box.evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(overflow).toBeGreaterThan(0);
  const more = page.getByRole("button", { name: /^More actions for / }).first();
  const [b, m] = [await box.boundingBox(), await more.boundingBox()];
  expect(m!.x + m!.width).toBeLessThanOrEqual(b!.x + b!.width);
  await more.click();
  await expect(page.getByRole("button", { name: "Add break after" })).toBeVisible();
});

test("start list: Remove this start takes one start off; Put back on Athletes returns it", async ({ page }) => {
  await page.goto("/#demo-pool");
  const summary = page.getByText(/^\d+ starts · \d+ discipline/);
  const count = async () => Number((await summary.textContent())!.match(/^(\d+)/)![1]);
  const before = await count();
  // The first start's menu: ⋯ on desktop, the move menu on a phone.
  const menu = page.getByRole("button", { name: isMobile(page) ? /^Move (?!break )/ : /^More actions for / }).first();
  const name = (await menu.getAttribute("aria-label"))!.replace(/^(Move|More actions for) /, "");
  await menu.click();
  await page.getByRole("button", { name: "Remove this start" }).click();
  await expect(summary).toHaveText(new RegExp(`^${before - 1} starts`));
  // Pool athletes have two starts: the other one stays on the list.
  await expect(page.locator("[data-start]").filter({ hasText: name }).filter({ visible: true })).toHaveCount(1);

  await goToTab(page, "Athletes");
  await expect(page.getByText(/^Start [12] is off the list\./)).toHaveCount(1);
  await page.getByRole("button", { name: "Put back" }).click();
  await expect(page.getByText(/is off the list\./)).toHaveCount(0);
  await goToTab(page, "Start list");
  await expect(summary).toHaveText(new RegExp(`^${before} starts`));
});

test("demo picker: pool with one start per athlete", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Pool demo" }).click();
  const picker = page.getByRole("dialog", { name: "Try a demo" });
  // Opened from Pool demo: pool is already chosen.
  await expect(picker.getByLabel("Pool")).toBeChecked();
  await expect(picker.getByText("Starts per athlete")).toBeVisible();
  await picker.getByText("1 start", { exact: true }).click();
  await picker.getByRole("button", { name: "Open the demo" }).click();
  await expect(page.getByRole("heading", { name: "Start list", exact: true })).toBeVisible();
  await expect(page.getByLabel("Event name")).toHaveValue("Sample Pool Classic");
  await expect(page.getByText(/^\d+ starts · \d+ disciplines/)).toBeVisible();
  // Pool lists mix disciplines, so there are no discipline header rows; each row has its chip.
  await expect(page.getByText(/^\d+ starts · \d+:\d\d–\d+:\d\d$/)).toHaveCount(0);
  await expect(page.getByText("BREAK", { exact: true }).filter({ visible: true })).toHaveCount(0);
});

test("the home page shows what the file needs with an example; the full how-to is in Help", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "What your file needs" })).toBeVisible();
  await expect(page.getByRole("table").getByText("Jonah Ibarra")).toBeVisible();
  const homeDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "sample-depth-2day.csv" }).click();
  expect((await homeDownload).suggestedFilename()).toBe("sample-depth-2day.csv");
  await expect(page.getByRole("heading", { name: "Getting your Google Forms export" })).toBeHidden();
  await page.getByRole("button", { name: "How it works" }).click();
  const help = page.getByRole("dialog", { name: "Help" });
  await expect(help.getByRole("heading", { name: "Getting your Google Forms export" })).toBeVisible();
  await expect(help.getByRole("heading", { name: "What your file needs" })).toBeVisible();
  const download = page.waitForEvent("download");
  await help.getByRole("button", { name: "sample-pool.csv" }).click();
  expect((await download).suggestedFilename()).toBe("sample-pool.csv");
  await page.keyboard.press("Escape");
  await expect(help).toBeHidden();
  await openMenu(page, null);
  await page.getByRole("button", { name: "Help", exact: true }).click();
  await expect(help).toBeVisible();
  await help.getByRole("button", { name: "Close help" }).click();
  await expect(help).toBeHidden();
});

test("countries show as IOC codes, or full names from More settings, on the list and the sheet", async ({ page }) => {
  await page.goto("/#demo-pool");
  const first = page.locator("[data-start]").first();
  // The pool sample types countries out ("Canada").
  await expect(first).toContainText("CAN");
  await expect(first).not.toContainText("Canada");

  if (isMobile(page)) await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByText("More settings", { exact: true }).click();
  await page.getByRole("group", { name: "Country" }).getByText("Canada", { exact: true }).click();
  if (isMobile(page)) await page.keyboard.press("Escape");
  await expect(first).toContainText("Canada");

  await goToTab(page, "Print & export");
  await expect(page.locator(".print-area tbody").getByText("Canada", { exact: true }).first()).toBeVisible();
});

test("first dynamic lane: a one-lane dynamic prints in lane 2 on every sheet", async ({ page }) => {
  await page.goto("/#demo-pool");
  if (isMobile(page)) await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByLabel("Dynamic lanes", { exact: true }).fill("1");
  await page.getByText("More settings", { exact: true }).click();
  await page.getByLabel("First dynamic lane").fill("2");
  if (isMobile(page)) await page.keyboard.press("Escape");

  await goToTab(page, "Print & export");
  const sheet = page.locator(".print-area");
  const laneOf = (disc: string) => sheet.locator("tbody tr", { hasText: disc }).first().locator("td").last();
  await expect(laneOf("DYN")).toHaveText("2");
  await page.getByText("Judge", { exact: true }).click();
  const judgeLane = sheet.locator("thead th").filter({ hasText: /^Lane$/ });
  await expect(judgeLane).toHaveCount(1);
  const col = await sheet.locator("thead th").allInnerTexts().then((h) => h.indexOf("Lane"));
  await expect(sheet.locator("tbody tr", { hasText: "DYN" }).first().locator("td").nth(col)).toHaveText("2");
});

test("an error while drawing shows a way out: save the project, reload, report", async ({ page }) => {
  await page.goto("/#demo");
  await expect(page.getByRole("heading", { name: "Start list" })).toBeVisible();
  // The demo has two days, and the day tabs format their dates on every render.
  await page.evaluate((msg) => {
    Date.prototype.toLocaleDateString = () => {
      throw new Error(msg);
    };
  }, TEST_CRASH);
  await goToTab(page, "Athletes");
  await expect(page.getByRole("heading", { name: "Something went wrong" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Report this problem" })).toHaveAttribute("href", /^mailto:help@startlistmaker\.online\?/);

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save project" }).click();
  expect((await download).suggestedFilename()).toMatch(/\.startlist\.json$/);

  await page.getByRole("button", { name: "Reload" }).click();
  await expect(page.getByRole("heading", { name: "Start list" })).toBeVisible();
});

test("closing the tab asks first when the work isn't remembered", async ({ page }) => {
  const leaveAsks = () =>
    page.evaluate(() => {
      const e = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(e);
      return e.defaultPrevented;
    });
  await page.goto("/");
  expect(await leaveAsks()).toBe(false);
  await paste(page, "Name\tGender\tDiscipline\tAnnounced Performance (AP)\nAna Lima\tFemale\tCWT\t30\n");
  await expect(page.getByRole("heading", { name: "Start list" })).toBeVisible();
  expect(await leaveAsks()).toBe(true);
  await openMenu(page, "session");
  await page.getByLabel("Remember on this device").check();
  expect(await leaveAsks()).toBe(false);
});

test("opens light; the dark toggle sticks across reloads until Clear all data", async ({ page }) => {
  await page.goto("/#demo");
  await expect(page.getByRole("heading", { name: "Start list" })).toBeVisible();
  const html = page.locator("html");
  await expect(html).not.toHaveClass(/dark/);
  await openMenu(page, null);
  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await expect(html).toHaveClass(/dark/);
  await page.reload();
  await expect(html).toHaveClass(/dark/);
  await clearAllData(page);
  expect(await page.evaluate(() => localStorage.length)).toBe(0);
});

test("start list: a start's menu moves it to a position and adds a break; the break bar edits and removes it", async ({ page }) => {
  await page.goto("/#demo");
  await expect(page.getByRole("heading", { name: "Start list" })).toBeVisible();
  // ⋯ on the table, the move button on a phone card; their names carry the athlete.
  const menus = page.getByRole("button", { name: isMobile(page) ? /^Move (?!break )/ : /^More actions for / });
  const label = (await menus.first().getAttribute("aria-label"))!;

  await menus.first().click();
  await page.getByRole("button", { name: "Move to position…" }).click();
  await page.getByLabel("Move to position").fill("3");
  await page.getByLabel("Move to position").press("Enter");
  await expect(menus.nth(2)).toHaveAttribute("aria-label", label);

  const bars = page.getByText("BREAK", { exact: true }).filter({ visible: true });
  const before = await bars.count();
  await menus.first().click();
  await page.getByRole("button", { name: "Add break after" }).click();
  await expect(bars).toHaveCount(before + 1);
  await page.getByRole("button", { name: "Edit", exact: true }).filter({ visible: true }).first().click();
  await page.getByLabel("Break length in minutes").fill("20");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText(/^20 min · /).filter({ visible: true })).toBeVisible();
  await page.getByRole("button", { name: "Remove break" }).filter({ visible: true }).first().click();
  await expect(bars).toHaveCount(before);
});

test("phone: a start's menu near the bottom of the screen opens upward, so every item is on screen", async ({ page }) => {
  test.skip(!isMobile(page), "the table's ⋯ menu opens beside the button");
  await page.goto("/#demo");
  const menu = page.getByRole("button", { name: /^Move (?!break )/ }).nth(2);
  // Put the button near the bottom edge, just above the sticky Print & export bar.
  const box = (await menu.boundingBox())!;
  await page.mouse.wheel(0, box.y - (page.viewportSize()!.height - 170));
  await expect.poll(async () => (await menu.boundingBox())!.y).toBeGreaterThan(page.viewportSize()!.height - 200);
  await menu.click();
  const last = page.getByRole("button", { name: "Remove this start" });
  await expect(last).toBeVisible();
  const item = (await last.boundingBox())!;
  expect(item.y + item.height).toBeLessThanOrEqual(page.viewportSize()!.height);
});

test("header: the privacy note and session menu open and close", async ({ page }) => {
  await page.goto("/#demo");
  await expect(page.getByRole("heading", { name: "Start list" })).toBeVisible();
  const lock = page.getByRole("button", { name: /^Local only/ });
  const note = page.getByText("Athlete data stays in this browser", { exact: true });
  await lock.click();
  await expect(note).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(note).toBeHidden();
  await expect(lock).toBeFocused();

  if (!isMobile(page)) await expect(page.getByRole("button", { name: "Temporary session" })).toBeVisible();
  await openMenu(page, "session");
  await page.getByLabel("Remember on this device").check();
  expect(await page.evaluate(() => localStorage.length)).toBeGreaterThan(0);
  await page.getByRole("contentinfo").click(); // a click outside closes it
  await expect(page.getByLabel("Remember on this device")).toBeHidden();
  if (!isMobile(page)) await expect(page.getByRole("button", { name: "Saved on this device" })).toBeVisible();
});

test.describe("in a German browser", () => {
  test.use({ locale: "de-AT" });

  test("language: follows the browser, changes without losing work, and is remembered; the sheet stays English", async ({ page }) => {
    await page.goto("/#demo");
    const html = page.locator("html");
    await expect(page.getByRole("heading", { name: "Startliste" })).toBeVisible();
    await expect(html).toHaveAttribute("lang", "de");
    await expect(page).toHaveTitle(/Startlisten/);
    // Nothing is stored until a language is picked.
    expect(await page.evaluate(() => localStorage.getItem("startlistmaker.language"))).toBeNull();

    await page.getByRole("navigation", { name: "Arbeitsbereich" }).getByRole("button", { name: "Druck & Export" }).click();
    const sheet = page.locator(".print-area");
    await expect(sheet).toHaveAttribute("lang", "en");
    await expect(sheet).toContainText("Depth competition");
    await expect(sheet).toContainText("Sep 5, 2026");
    await page.getByLabel("Name des Wettkampfs").fill("Attersee Open");

    const pick = async (menu: RegExp, language: string) => {
      await page.getByRole("button", { name: isMobile(page) ? /^Men[uü]$/ : menu }).click();
      await page.getByRole("button", { name: language }).click();
    };
    await pick(/^Sprache/, "English");
    await expect(page.getByRole("heading", { name: "Print & export" })).toBeVisible();
    await expect(html).toHaveAttribute("lang", "en");
    await expect(page.getByLabel("Event name")).toHaveValue("Attersee Open");

    await page.reload();
    await expect(page.getByRole("heading", { name: "Print & export" })).toBeVisible();
    await pick(/^Language/, "Deutsch");
    await expect(page.getByRole("heading", { name: "Druck & Export" })).toBeVisible();
  });
});

test.describe("in a Hong Kong browser", () => {
  test.use({ locale: "zh-HK" });

  test("Chinese: a pasted Chinese form builds the list; names keep their order and the sheet stays English", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("lang", "zh-Hant-HK");
    await page.getByRole("button", { name: "從試算表貼上" }).click();
    const rows = [
      ["時間戳記", "姓氏", "名字", "性別", "國家／地區", "項目", "預報成績", "潛水時間"],
      ["", "陳", "大文", "男", "香港", "恒重深潛 CWT", "40米", "1分30秒"],
      ["", "Lee", "Ka Yan", "女", "Hong Kong", "Free Immersion (FIM)", "35", "2:00"],
    ];
    await page.getByLabel("貼上的儲存格").fill(rows.map((r) => r.join("\t")).join("\n"));
    await page.getByRole("button", { name: "讀取貼上的資料" }).click();
    await expect(page.getByRole("heading", { name: "出賽名單" })).toBeVisible();
    await expect(page.getByText("2 次出賽 · 2 個項目")).toBeVisible();

    await page.getByRole("navigation", { name: "工作區" }).getByRole("button", { name: "列印及匯出" }).click();
    const sheet = page.locator(".print-area");
    await expect(sheet).toHaveAttribute("lang", "en");
    await expect(sheet).toContainText("Diver Name");
    await expect(sheet.getByRole("row", { name: /陳大文/ })).toContainText("HKG");
    await expect(sheet.getByRole("row", { name: /陳大文/ })).toContainText("1:30");
    await expect(sheet.getByRole("row", { name: /Ka Yan Lee/ })).toContainText("FIM");
  });
});
