// `npm run shots:pseudo`: the screens of visual.spec.ts in the made-up language of tests/pseudo.ts.
// Fails on text that isn't in src/i18n/ and on anything longer text pushes off the screen.
// Images land in tmp/shots/pseudo-desktop/ and tmp/shots/pseudo-mobile/.
import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

const PORT = 4175;
const VITE = "vite.pseudo.config.ts";

// Read by tests/e2e/language.ts; the workers load this file too.
process.env.PSEUDO = "1";

export default defineConfig({
  ...base,
  testMatch: "visual.spec.ts",
  // Not the shared test-results/, which every run empties first.
  outputDir: "tmp/test-results-pseudo",
  use: { ...base.use, baseURL: `http://localhost:${PORT}` },
  projects: base.projects?.map((p) => ({ ...p, name: `pseudo-${p.name}` })),
  webServer: {
    command: `npx vite build -c ${VITE} && npx vite preview -c ${VITE} --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
