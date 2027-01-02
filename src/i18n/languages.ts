/**
 * The languages the app comes in. Adding one: its JSON file, a line here and a
 * line in LOADERS (./index).
 */
export const LANGUAGES = [
  { id: "en", name: "English", locale: "en-US" },
  { id: "de", name: "Deutsch", locale: "de-DE" },
] as const;

export type Language = (typeof LANGUAGES)[number]["id"];

const isLanguage = (id: string | null | undefined): id is Language => LANGUAGES.some((l) => l.id === id);

/** The first of the browser's languages the app has ("de-AT" → German), or English. */
export function matchLanguage(wanted: readonly string[]): Language {
  for (const tag of wanted) {
    const id = tag.toLowerCase().split("-")[0];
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
