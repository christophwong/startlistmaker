import type en from "./en.json";

/**
 * A message as a key and values, without its text. `lib/` and the store return
 * these, so what's wrong with a row (or what just happened) can be compared,
 * saved and shown in any language. `t()` in ./index turns one into text.
 */

export type MessageKey = keyof typeof en;

type Item = string | number | Msg;
/** A list is joined the way the language does ("row 5, row 9"). */
export type Value = Item | Item[];
export type Values = Record<string, Value>;

export interface Msg {
  key: MessageKey;
  values?: Values;
}

export const msg = (key: MessageKey, values?: Values): Msg => (values ? { key, values } : { key });

/** Equal for two messages that say the same, for finding repeats and React keys. */
export const msgId = (m: Msg): string => JSON.stringify(m);

/** An error the user is told about. */
export class UserError extends Error {
  readonly msg: Msg;
  constructor(m: Msg) {
    super(m.key);
    this.msg = m;
  }
}
