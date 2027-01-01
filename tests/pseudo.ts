import { IntlMessageFormat } from "intl-messageformat";

/**
 * A made-up language for testing: "Start list" → "Šţààŕţ ļîîšţ". Text that
 * isn't in src/i18n/ stays plain English on the screen, so it stands out, and
 * the doubled vowels make everything about a third longer, so text that will
 * be cut off or overflow in German does it here first.
 * `npm run shots:pseudo` builds the app in it. It's never in a real build.
 */

type Ast = ReturnType<IntlMessageFormat["getAst"]>;
type Element = Ast[number];

const PLAIN = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
const ACCENTED = "àƀçðéƒĝĥîĵķļɱñöþɋŕšţûṽŵẋýžÀƁÇÐÉƑĜĤÎĴĶĻṀÑÖÞɊŔŠŢÛṼŴẊÝŽ";

const pseudoText = (text: string) =>
  [...text]
    .map((c) => {
      const accented = ACCENTED[PLAIN.indexOf(c)] ?? c;
      return /[aeiou]/.test(c) ? accented + accented : accented;
    })
    .join("");

/** The parsed message with its text changed; arguments, plural forms and tags stay. */
function pseudoElement(e: Element): Element {
  if ("options" in e) {
    const options = Object.entries(e.options).map(([k, o]) => [k, { ...o, value: o.value.map(pseudoElement) }]);
    return { ...e, options: Object.fromEntries(options) };
  }
  if ("children" in e) return { ...e, children: e.children.map(pseudoElement) };
  return "value" in e && isText(e) ? { ...e, value: pseudoText(e.value) } : e;
}

/** Literal text is type 0 in the parser's output. */
export const isText = (e: Element): boolean => (e.type as number) === 0;

export const parseMessage = (message: string): Ast => new IntlMessageFormat(message, "en").getAst();

/** Parsed messages; IntlMessageFormat takes those as well as strings. */
export const pseudoMessages = (messages: Record<string, string>): Record<string, Ast> =>
  Object.fromEntries(Object.entries(messages).map(([k, m]) => [k, parseMessage(m).map(pseudoElement)]));
