import { IntlMessageFormat } from "intl-messageformat";
import { createElement, Fragment, useSyncExternalStore, type ReactNode } from "react";
import en from "./en.json";
import { LANGUAGES, rememberLanguage, type Language } from "./languages";
import type { MessageKey, Msg, Value, Values } from "./message";

/**
 * The app's text, in ICU MessageFormat, one JSON file per language. Use `t()`
 * for plain text (it works outside React too: `confirm()`, labels, notices) and
 * `rich()` for text with bold parts, links or buttons in it.
 *
 * Call them while drawing, never in a module's constants, so a change of
 * language reaches every string. Text that's printed or exported isn't here:
 * the sheets stay English (lib/export).
 */

type Messages = Record<MessageKey, string>;

/** Every language but English is its own file, loaded from our own origin when it's chosen. */
const LOADERS: Record<Exclude<Language, "en">, () => Promise<{ default: Messages }>> = {
  de: () => import("./de.json"),
  "zh-Hant-HK": () => import("./zh-Hant-HK.json"),
};

let language: Language = "en";
let messages: Messages = en;
/** The last one asked for, so a slow file can't undo a later choice. */
let wanted: Language = "en";
const listeners = new Set<() => void>();

/** For dates and numbers in the app's own text. */
export const locale = (): string => LANGUAGES.find((l) => l.id === language)!.locale;

const formats = new Map<MessageKey, IntlMessageFormat>();

function formatOf(key: MessageKey): IntlMessageFormat {
  let f = formats.get(key);
  if (!f) formats.set(key, (f = new IntlMessageFormat(messages[key], locale())));
  return f;
}

/**
 * Loads a language and redraws the app in it. Rejects when its file can't be
 * loaded; the old one stays. `save` only when it's picked in the header, so a
 * visit that never picks one keeps following the browser.
 */
export async function setLanguage(next: Language, save = false): Promise<void> {
  wanted = next;
  const loaded = next === "en" ? en : (await LOADERS[next]()).default;
  if (wanted !== next) return;
  language = next;
  messages = loaded;
  formats.clear();
  document.documentElement.lang = next;
  document.title = t("app.title");
  if (save) rememberLanguage(next);
  listeners.forEach((redraw) => redraw());
}

const subscribe = (redraw: () => void) => {
  listeners.add(redraw);
  return () => listeners.delete(redraw);
};

/** The app's language. App uses it, so a change redraws every `t()` under it (nothing there is memo()ed). */
export const useLanguage = (): Language => useSyncExternalStore(subscribe, () => language);

/** A bold part, link or button: gets the text between its tags. */
type Tag = (text: ReactNode) => ReactNode;
type RichValues = Record<string, Value | Tag>;

const item = (v: string | number | Msg) => (typeof v === "object" ? t(v) : v);
const value = (v: Value): string | number => (Array.isArray(v) ? v.map(item).join(t("common.listSeparator")) : item(v));
const children = (parts: ReactNode[]) => createElement(Fragment, null, ...parts);

/** A broken message shows its pattern instead of taking the page down; the e2e suite fails on the console error. */
function broken(key: MessageKey, error: unknown): string {
  console.error(`Message "${key}" can't be shown`, error);
  return messages[key] ?? key;
}

export function t(message: MessageKey | Msg, values?: Values): string {
  const m = typeof message === "string" ? { key: message, values } : message;
  try {
    const given = Object.entries(m.values ?? {}).map(([k, v]) => [k, value(v)]);
    return formatOf(m.key).format(Object.fromEntries(given)) as string;
  } catch (e) {
    return broken(m.key, e);
  }
}

/** Text with tags: `<b>` is bold unless given, every other tag needs its function in `values`. */
export function rich(key: MessageKey, values: RichValues = {}): ReactNode {
  const tags: RichValues = { b: (text) => createElement("strong", null, text), ...values };
  try {
    const given = Object.entries(tags).map(([k, v]) => [k, typeof v === "function" ? (parts: ReactNode[]) => v(children(parts)) : value(v)]);
    const out = formatOf(key).format<ReactNode>(Object.fromEntries(given));
    return Array.isArray(out) ? children(out) : out;
  } catch (e) {
    return broken(key, e);
  }
}
