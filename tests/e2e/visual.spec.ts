// Layout check and screenshots for each main screen, in both themes, on desktop and mobile.
// `npm run shots` runs only this file; images land in tmp/shots/<project>/<screen>-<theme>.png.
// The overflow check fails on anything that pokes out past the right edge of the viewport,
// so cut-off and overflowing UI is caught without anyone looking at the images.
// `npm run shots:pseudo` runs it on a build in a made-up language (tests/pseudo.ts), where it also
// fails on text that isn't in src/i18n/. `npm run shots:de` and `shots:zh` run it in German and Chinese.
// So find things with tr(), not their English text.
import fs from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { PSEUDO, tr } from "./language";

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1280) < 768;
const startList = (page: Page) => page.getByRole("heading", { name: tr("list.title") });

async function openTab(page: Page, name: string) {
  await page.getByRole("navigation", { name: tr("tabs.label") }).getByRole("button", { name, exact: true }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
}

async function openWorkspaceTab(page: Page, name: string) {
  await page.goto("/#demo");
  await expect(startList(page)).toBeVisible();
  await openTab(page, name);
}

async function paste(page: Page, rows: string[][]) {
  await page.goto("/");
  await page.getByRole("button", { name: tr("home.paste") }).click();
  await page.getByLabel(tr("home.pasteLabel")).fill(rows.map((r) => r.join("\t")).join("\n"));
  await page.getByRole("button", { name: tr("home.pasteRead") }).click();
}

const PROBLEMS = [
  ["Name", "Gender", "Country", "Discipline", "AP", "PB"],
  ["Ana Lima", "Female", "Brazil", "CWT", "30", "x"],
  ["Bo Chen", "", "Tahiti", "FIM", "", ""],
  ["Bo Chen", "Male", "China", "STA", "25", ""],
  ["Cy Park", "Male", "South Korea", "CWT, FIM", "25", "30"],
];

const RESULTS = [
  "Diver Name,Gender,Country,Discipline,AP,RP,Card,Notes,Points",
  "Ana Reef,F,Canada,STA,1:00,2:59,WHITE,ok,35.8",
  'Bo Kelp,M,China,DYNB,40,101 m,RED,"dqsp,dqother",0',
  "Cy Tide,M,USA,DNF,55,,YELLOW,pull,",
].join("\n");

async function openResults(page: Page) {
  await page.goto("/");
  await page.getByLabel(tr("home.uploadResultsLabel")).setInputFiles({ name: "Cove-Classic-results.csv", mimeType: "text/csv", buffer: Buffer.from(RESULTS) });
  await expect(page.locator(".print-area")).toContainText("101 m");
}

const screens: { name: string; open: (page: Page) => Promise<void> }[] = [
  {
    name: "home",
    open: async (page) => {
      await page.goto("/");
      // Nothing is drawn until the language has loaded.
      await expect(page.getByRole("heading", { name: tr("home.title") })).toBeVisible();
    },
  },
  {
    name: "start-list",
    open: async (page) => {
      await page.goto("/#demo");
      await expect(startList(page)).toBeVisible();
    },
  },
  {
    name: "demo-picker",
    open: async (page) => {
      await page.goto("/");
      await page.getByRole("button", { name: tr("home.demoDepth") }).click();
      await expect(page.getByRole("dialog", { name: tr("demo.title") })).toBeVisible();
    },
  },
  {
    name: "settings",
    open: async (page) => {
      await page.goto("/#demo-pool");
      await expect(startList(page)).toBeVisible();
      if (isPhone(page)) await page.getByRole("button", { name: tr("list.settings"), exact: true }).click();
      await page.getByText(tr("settings.more"), { exact: true }).click();
      await page.getByText(tr("settings.more"), { exact: true }).scrollIntoViewIfNeeded();
      await page.getByLabel(tr("settings.firstLane")).scrollIntoViewIfNeeded();
    },
  },
  {
    name: "columns",
    open: async (page) => {
      await page.goto("/#demo");
      await page.getByRole("button", { name: tr("bar.columns") }).click();
      await expect(page.getByRole("dialog", { name: tr("columns.title") })).toBeVisible();
    },
  },
  {
    name: "missing-column",
    open: async (page) => {
      await paste(page, [["Name", "Gender", "Discipline", "Target"], ["Ana Lima", "Female", "CWT", "30"], ["Bo Chen", "Male", "FIM", "40"]]);
      await expect(page.getByRole("heading", { name: tr("missing.title", { n: 1 }) })).toBeVisible();
    },
  },
  {
    name: "not-on-list",
    open: async (page) => {
      await paste(page, PROBLEMS);
      await expect(page.getByRole("button", { name: tr("tray.leaveOff") }).first()).toBeVisible();
    },
  },
  { name: "athletes", open: (page) => openWorkspaceTab(page, tr("tabs.athletes")) },
  {
    name: "athletes-problems",
    open: async (page) => {
      await paste(page, PROBLEMS);
      await openTab(page, tr("tabs.athletes"));
    },
  },
  { name: "print-export", open: (page) => openWorkspaceTab(page, tr("tabs.print")) },
  {
    name: "officials",
    open: async (page) => {
      await openWorkspaceTab(page, tr("tabs.print"));
      await page.getByText(tr("print.sheetName", { sheet: "SAFETY" }), { exact: true }).click();
      await page.getByRole("button", { name: tr("print.setNames") }).click();
      await expect(page.getByRole("heading", { name: tr("crew.title") })).toBeVisible();
    },
  },
  { name: "results", open: openResults },
  {
    name: "remarks",
    open: async (page) => {
      await openResults(page);
      await page.getByRole("button", { name: tr("remarks.edit"), exact: true }).click();
      await expect(page.getByRole("dialog", { name: tr("remarks.edit") })).toBeVisible();
    },
  },
  {
    name: "language",
    open: async (page) => {
      await page.goto("/#demo");
      await expect(startList(page)).toBeVisible();
      const button = isPhone(page) ? tr("header.menu") : new RegExp(`^${tr("header.language")}`);
      await page.getByRole("button", { name: button }).click();
      await expect(page.getByRole("button", { name: "Deutsch" })).toBeVisible();
    },
  },
  {
    name: "help",
    open: async (page) => {
      await page.goto("/#demo");
      await expect(startList(page)).toBeVisible();
      if (isPhone(page)) await page.getByRole("button", { name: tr("header.menu") }).click();
      await page.getByRole("button", { name: tr("header.help") }).click();
      await expect(page.getByRole("dialog", { name: tr("help.title") })).toBeVisible();
    },
  },
];

// Elements whose right edge is past the viewport, ignoring ones inside a sideways-scrolling container.
async function overflowing(page: Page) {
  return page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const scrolls = (el: Element) => {
      for (let p = el.parentElement; p; p = p.parentElement) {
        const x = getComputedStyle(p).overflowX;
        if (x === "auto" || x === "scroll" || x === "hidden" || x === "clip") return true;
      }
      return false;
    };
    const out: string[] = [];
    for (const el of document.body.querySelectorAll("*")) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0 || r.right <= width + 1 || scrolls(el)) continue;
      const label = (el.textContent ?? "").trim().slice(0, 40);
      out.push(`<${el.tagName.toLowerCase()}> right=${Math.round(r.right)} > ${width}: "${label}"`);
    }
    if (document.documentElement.scrollWidth > width + 1) {
      out.unshift(`page scrolls sideways: ${document.documentElement.scrollWidth} > ${width}`);
    }
    return out.slice(0, 10);
  });
}

// English that's right in any language: the brand, the sheets' own words, and what's in the
// files (names, countries, disciplines, headers).
const BRAND = ["Start List Maker", "Christoph Wong", "help@startlistmaker.online", "EN", "English", "Deutsch"];
const SHEET = ["Time", "OT", "WT", "Check-in", "DISP", "Result", "Remark", "1:30 PM"];
const FILES = ["sample-depth-2day.csv", "sample-pool.csv", "Cove-Classic-results.csv", "Dive Time", "PB", "CWTB", "DYNB"];
const cells = [RESULTS, ...["depth-2day", "pool"].map((n) => fs.readFileSync(`src/samples/${n}.csv`, "utf8"))].flatMap((f) => f.split(/[,\n"]+/));
const names = cells.filter((c) => /^[A-Z][a-z]+ [A-Z][a-z]+$/.test(c) && c !== "Email Address").flatMap((c) => c.split(" "));
const DATA = [...new Set([...BRAND, ...SHEET, ...FILES, ...PROBLEMS.flat(), ...cells, ...names].map((s) => s.trim()))]
  .filter((s) => /[A-Za-z]{2}/.test(s))
  .sort((a, b) => b.length - a.length)
  .map((s) => new RegExp(`(?<![A-Za-z])${s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![A-Za-z])`, "g"));
/** Country codes and disciplines. */
const CODE = /\b[A-Z]{3}\b/g;
const DATE = /\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun), [A-Z][a-z]{2} \d+, \d{4}\b/g;

/** The build in Help: a date and a commit, whose hash can have letters side by side. */
const BUILD = /\d{4}-\d{2}-\d{2} · [0-9a-f]{7,}/g;

/** English left on the screen in a pseudo-language build: text that isn't in src/i18n/. */
async function untranslated(page: Page) {
  const texts = await page.evaluate(() => {
    const out: string[] = [];
    const root = document.querySelector("dialog[open]") ?? document.body;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement!;
      if (!el.closest("script, style, .print-area") && el.checkVisibility()) out.push(n.textContent!);
    }
    for (const el of root.querySelectorAll("*")) {
      for (const a of ["aria-label", "title", "placeholder", "alt"]) if (el.hasAttribute(a)) out.push(el.getAttribute(a)!);
    }
    return out;
  });
  const left = (s: string) => [BUILD, DATE, ...DATA, CODE].reduce((rest, known) => rest.replace(known, ""), s);
  return [...new Set(texts)].filter((s) => /[A-Za-z]{2}/.test(left(s)));
}

// The narrowest width with the desktop header, which has the least room for longer languages.
test("the desktop header fits a tablet", async ({ page }, info) => {
  await page.setViewportSize({ width: 1024, height: 800 });
  await page.goto("/#demo");
  await expect(startList(page)).toBeVisible();
  await page.screenshot({ path: `tmp/shots/${info.project.name}/tablet-light.png` });
  expect(await overflowing(page)).toEqual([]);
});

for (const theme of ["light", "dark"] as const) {
  for (const screen of screens) {
    test(`${screen.name} (${theme}) fits the viewport`, async ({ page }, info) => {
      await page.addInitScript((dark) => dark && localStorage.setItem("startlistmaker.theme", "dark"), theme === "dark");
      await screen.open(page);
      await page.screenshot({ path: `tmp/shots/${info.project.name}/${screen.name}-${theme}.png` });
      expect(await overflowing(page)).toEqual([]);
      if (PSEUDO) expect(await untranslated(page)).toEqual([]);
    });
  }
}
