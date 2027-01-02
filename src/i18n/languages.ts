/**
 * The languages the app comes in. Adding one: its JSON file, a line here and a
 * line in LOADERS (./index). `beta` tags it in the header until organizers who
 * speak it have checked the text.
 */
export const LANGUAGES = [
  { id: "en", name: "English", short: "EN", locale: "en-US", beta: false },
  { id: "de", name: "Deutsch", short: "DE", locale: "de-DE", beta: true },
  { id: "zh-Hant-HK", name: "繁體中文（香港）", short: "繁", locale: "zh-Hant-HK", beta: true },
] as const;

export type Language = (typeof LANGUAGES)[number]["id"];

const isLanguage = (id: string | null | undefined): id is Language => LANGUAGES.some((l) => l.id === id);

/** Traditional Chinese, whatever the region: Taiwan gets the Hong Kong text until it has its own. */
const TRADITIONAL = /^(zh|yue)-(hant|hk|mo|tw)\b|^yue$/;

/**
 * The first of the browser's languages the app has ("de-AT" → German), or
 * English. Simplified Chinese ("zh-CN", plain "zh") isn't one yet, so it's
 * passed over like any other language the app lacks.
 */
export function matchLanguage(wanted: readonly string[]): Language {
  for (const tag of wanted) {
    const lower = tag.toLowerCase();
    if (TRADITIONAL.test(lower)) return "zh-Hant-HK";
    const id = lower.split("-")[0];
    if (isLanguage(id)) return id;
  }
  return "en";
}

/** Kept only once a language is picked in the header; "Clear all data" removes it, like the theme. */
export const LANGUAGE_KEY = "startlistmaker.language";

/** The language picked on an earlier visit, or else the browser's. */
export function preferredLanguage(): Language {
  try {
    const saved = localStorage.getItem(LANGUAGE_KEY);
    if (isLanguage(saved)) return saved;
  } catch {
    // private window or blocked storage
  }
  return matchLanguage(navigator.languages);
}

export function rememberLanguage(id: Language) {
  try {
    localStorage.setItem(LANGUAGE_KEY, id);
  } catch {
    // the choice still works for this page
  }
}
