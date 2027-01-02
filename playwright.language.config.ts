// `npm run shots:de` and `shots:zh`: the screens of visual.spec.ts and the accessibility checks of a11y.spec.ts in another
// language, on the normal build. The browser is set to that language and the app follows it, as on a first visit.
// Fails on anything longer text pushes off the screen. Images land in tmp/shots/<language>-{desktop,mobile}/.
import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

// Also read by tests/e2e/language.ts; the workers load this file too.
const language = process.env.APP_LANGUAGE;
if (!language) throw new Error("Set APP_LANGUAGE, e.g. APP_LANGUAGE=de");

// Its own port, build and results folders, so it never overwrites another suite's. Vite still allows only one
// build and one preview per project, so run the suites one after another.
const PORT = 4176;
const OUT = `tmp/${language}-dist`;

export default defineConfig({
  ...base,
  testMatch: ["visual.spec.ts", "a11y.spec.ts"],
  outputDir: `tmp/test-results-${language}`,
  use: { ...base.use, baseURL: `http://localhost:${PORT}` },
  projects: base.projects?.map((p) => ({ ...p, name: `${language}-${p.name}`, use: { ...p.use, locale: language } })),
  webServer: {
    command: `npx vite build --outDir ${OUT} && npx vite preview --outDir ${OUT} --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
