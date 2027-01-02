import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { tr } from "./language";

/**
 * axe-core (WCAG 2.1 A and AA) on each screen, in both themes. axe runs inside
 * the page, so it makes no requests of its own. `npm run shots:de` runs it in
 * German too, so find things with tr().
 */

async function violations(page: Page, screen: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  return violations.map((v) => `${screen}: ${v.id} (${v.impact}) ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(" | ")}`);
}

for (const theme of ["light", "dark"] as const) {
  test(`no accessibility violations on any screen (${theme})`, async ({ page }) => {
    await page.addInitScript((dark) => dark && localStorage.setItem("startlistmaker.theme", "dark"), theme === "dark");
    const found: string[] = [];

    await page.goto("/");
    // Nothing is drawn until the language has loaded.
    await expect(page.getByRole("heading", { name: tr("home.title") })).toBeVisible();
    found.push(...(await violations(page, "home")));

    await page.goto("/#demo");
    await expect(page.getByRole("heading", { name: tr("list.title") })).toBeVisible();
    await expect(page.locator("html")).toHaveClass(theme === "dark" ? /dark/ : /^(?!.*dark)/);
    found.push(...(await violations(page, "start list")));

    for (const name of [tr("tabs.athletes"), tr("tabs.print")]) {
      await page.getByRole("navigation", { name: tr("tabs.label") }).getByRole("button", { name, exact: true }).click();
      await expect(page.getByRole("heading", { name })).toBeVisible();
      found.push(...(await violations(page, name)));
    }

    // The Results sheet with its upload, then with results on it.
    await page.getByText(tr("print.sheetName", { sheet: "RESULTS" }), { exact: true }).click();
    const csv = "Diver Name,Discipline,AP,RP,Card\nAna Reef,FIM,20,,WHITE\nBo Kelp,CWT,30,31,WHITE";
    await page.getByLabel(tr("results.upload")).setInputFiles({ name: "r.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
    await expect(page.locator(".print-area")).toContainText("31 m");
    found.push(...(await violations(page, "results")));
    await page.getByRole("button", { name: tr("remarks.edit"), exact: true }).click();
    await page.getByText(tr("remarks.codes"), { exact: true }).click();
    found.push(...(await violations(page, "remarks")));
    await page.getByRole("button", { name: tr("common.done") }).click();

    // The languages are in the menu on a phone, and have their own on a desktop.
    const phone = (page.viewportSize()?.width ?? 1280) < 768;
    const menu = page.getByRole("button", { name: phone ? tr("header.menu") : new RegExp(`^${tr("header.language")}`) });
    await menu.click();
    await expect(page.getByRole("button", { name: "Deutsch" })).toBeVisible();
    found.push(...(await violations(page, "languages")));
    if (!phone) await menu.click();

    await page.getByRole("button", { name: tr("header.help") }).click();
    await expect(page.getByRole("dialog", { name: tr("help.title") })).toBeVisible();
    found.push(...(await violations(page, "help")));

    expect(found).toEqual([]);
  });
}
