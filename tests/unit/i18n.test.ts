import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { LANGUAGES, matchLanguage } from "~/i18n/languages";
import { isText, parseMessage, pseudoMessages } from "../pseudo";

// The types make sure every key used in the code exists. These tests cover what
// types can't see in a JSON file: each message's arguments, keys nothing uses
// any more, and languages that don't match English.

type Messages = Record<string, string>;
type Ast = ReturnType<typeof parseMessage>;

const DIR = "src/i18n";
const languages = fs.readdirSync(DIR).filter((f) => f.endsWith(".json"));
const read = (file: string): Messages => JSON.parse(fs.readFileSync(path.join(DIR, file), "utf8"));
const en = read("en.json");

/** The names a message needs: its arguments and tags. `<b>` has a default. */
function argumentsOf(ast: Ast, found = new Set<string>()): Set<string> {
  for (const e of ast) {
    if (isText(e)) continue;
    if ("value" in e && !("children" in e && e.value === "b")) found.add(e.value);
    if ("options" in e) for (const o of Object.values(e.options)) argumentsOf(o.value, found);
    if ("children" in e) argumentsOf(e.children, found);
  }
  return found;
}
const needs = (m: string) => [...argumentsOf(parseMessage(m))].sort();

const source = fs
  .readdirSync("src", { recursive: true, encoding: "utf8" })
  .filter((f) => /\.tsx?$/.test(f) && !/\.test\.ts$/.test(f))
  .map((f) => ({ file: f, code: fs.readFileSync(path.join("src", f), "utf8") }));

/** Splits on commas that aren't inside brackets or quotes. */
function topLevel(code: string): string[] {
  const parts = [""];
  let depth = 0;
  let quote = "";
  for (let i = 0; i < code.length; i++) {
    const c = code[i];
    if (quote) {
      if (c === "\\") parts[parts.length - 1] += code[i++];
      else if (c === quote) quote = "";
    } else if (/["'`]/.test(c)) quote = c;
    else if (/[([{]/.test(c)) depth++;
    else if (/[)\]}]/.test(c)) depth--;
    else if (c === "," && depth === 0) {
      parts.push("");
      continue;
    }
    parts[parts.length - 1] += code[i];
  }
  return parts.map((p) => p.trim()).filter(Boolean);
}

/** The text up to the bracket that closes the one just before `from`. */
function insideBrackets(code: string, from: number): string {
  let depth = 1;
  let quote = "";
  for (let i = from; i < code.length; i++) {
    const c = code[i];
    if (quote) {
      if (c === "\\") i++;
      else if (c === quote) quote = "";
    } else if (/["'`]/.test(c)) quote = c;
    else if (/[([{]/.test(c)) depth++;
    else if (/[)\]}]/.test(c) && --depth === 0) return code.slice(from, i);
  }
  throw new Error(`No closing bracket after ${code.slice(from, from + 60)}`);
}

interface Call {
  file: string;
  keys: string[];
  /** null when the values aren't written out at the call */
  given: string[] | null;
}

/** Every t(), msg() and rich() with its keys written out (`a ? "x" : "y"` has two). */
const calls: Call[] = source.flatMap(({ file, code }) =>
  [...code.matchAll(/(?<![\w.])(?:t|msg|rich)\(/g)].flatMap((m): Call[] => {
    const [first, values] = topLevel(insideBrackets(code, m.index + m[0].length));
    const keys = [...(first ?? "").matchAll(/"([^"]+)"/g)].map((k) => k[1]).filter((k) => k in en);
    if (!keys.length) return [];
    if (!values) return [{ file, keys, given: [] }];
    if (!values.startsWith("{") || values.includes("...")) return [{ file, keys, given: null }];
    return [{ file, keys, given: topLevel(values.slice(1, -1)).map((p) => /^\w+/.exec(p)![0]) }];
  }),
);

describe("messages", () => {
  it("finds the calls in the source", () => expect(calls.length).toBeGreaterThan(250));

  it("each call gives its message exactly the values it needs", () => {
    const wrong = calls.flatMap(({ file, keys, given }) =>
      keys.flatMap((k) => {
        const need = needs(en[k]);
        // Giving `b` restyles the message's <b>.
        const has = given?.filter((g) => g !== "b" || need.includes(g)).sort();
        return !has || has.join() === need.join() ? [] : [`${file}: ${k} needs (${need}), gets (${has})`];
      }),
    );
    expect(wrong).toEqual([]);
  });

  it("has none the app doesn't use", () => {
    const code = source.map((s) => s.code).join("\n");
    const prefixes = [...code.matchAll(/`([a-z]\w*(?:\.\w+)*\.)\$\{/g)].map((m) => m[1]);
    const unused = Object.keys(en).filter((k) => !code.includes(`"${k}"`) && !prefixes.some((p) => k.startsWith(p)));
    expect(unused).toEqual([]);
  });

  it.each(languages)("%s has every message, with the same values as English", (file) => {
    const messages = read(file);
    expect(Object.keys(messages).sort()).toEqual(Object.keys(en).sort());
    const wrong = Object.keys(en).filter((k) => needs(messages[k]).join() !== needs(en[k]).join());
    expect(wrong).toEqual([]);
  });
});

describe("languages", () => {
  it("has a file for each language, and no others", () => {
    expect(LANGUAGES.map((l) => `${l.id}.json`).sort()).toEqual([...languages].sort());
  });

  it("follows the browser's first language the app has", () => {
    expect(matchLanguage(["de-AT", "en"])).toBe("de");
    expect(matchLanguage(["en-GB", "de"])).toBe("en");
    expect(matchLanguage(["fr-FR", "de"])).toBe("de");
    expect(matchLanguage(["fr-FR"])).toBe("en");
    expect(matchLanguage([])).toBe("en");
  });

  it("gives Traditional Chinese readers the Hong Kong text, and passes over Simplified", () => {
    for (const tag of ["zh-HK", "zh-Hant-HK", "zh-TW", "zh-MO", "zh-Hant", "yue-Hant-HK", "yue"]) expect(matchLanguage([tag, "en"])).toBe("zh-Hant-HK");
    for (const tag of ["zh-CN", "zh", "zh-Hans-HK", "zh-SG"]) expect(matchLanguage([tag])).toBe("en");
    expect(matchLanguage(["zh-CN", "de"])).toBe("de");
  });

  it("has the title of index.html, which shows until the app is loaded", () => {
    expect(fs.readFileSync("index.html", "utf8")).toContain(`<title>${en["app.title"]}</title>`);
  });
});

describe("pseudo-language", () => {
  it("leaves no plain letters, and keeps the values", () => {
    const plain: string[] = [];
    const look = (key: string, ast: Ast) => {
      for (const e of ast) {
        if ("value" in e && isText(e) && /[A-Za-z]/.test(e.value)) plain.push(key);
        if ("options" in e) for (const o of Object.values(e.options)) look(key, o.value);
        if ("children" in e) look(key, e.children);
      }
    };
    for (const [key, ast] of Object.entries(pseudoMessages(en))) {
      look(key, ast);
      expect([...argumentsOf(ast)].sort()).toEqual(needs(en[key]));
    }
    expect(plain).toEqual([]);
  });
});
