// The app in tests/pseudo.ts's made-up language instead of English, for `npm run shots:pseudo`. Never deployed.
import { mergeConfig, type Plugin } from "vite";
import { pseudoMessages } from "./tests/pseudo";
import base from "./vite.config";

const pseudoLanguage: Plugin = {
  name: "pseudo-language",
  enforce: "pre",
  transform(code, id) {
    if (id.endsWith("/src/i18n/en.json")) return { code: JSON.stringify(pseudoMessages(JSON.parse(code))), map: null };
  },
};

export default mergeConfig(base, { plugins: [pseudoLanguage], build: { outDir: "tmp/pseudo-dist" } });
