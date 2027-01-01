import { IntlMessageFormat } from "intl-messageformat";
import { createElement, Fragment, type ReactNode } from "react";
import en from "./en.json";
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

/** For dates and numbers in the app's own text. */
export const LOCALE = "en-US";
const messages: Record<MessageKey, string> = en;

const formats = new Map<MessageKey, IntlMessageFormat>();

function formatOf(key: MessageKey): IntlMessageFormat {
  let f = formats.get(key);
  if (!f) formats.set(key, (f = new IntlMessageFormat(messages[key], LOCALE)));
  return f;
}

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
