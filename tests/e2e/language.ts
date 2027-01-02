import fs from "node:fs";
import { IntlMessageFormat } from "intl-messageformat";
import type { MessageKey } from "../../src/i18n/message";
import { pseudoMessages } from "../pseudo";

/** The app under test was built in the made-up language (playwright.pseudo.config.ts). */
export const PSEUDO = process.env.PSEUDO === "1";
/** The browser's language, which the app follows (playwright.language.config.ts). */
const LANGUAGE = process.env.APP_LANGUAGE ?? "en";

type Messages = Record<MessageKey, string>;
const read = (language: string): Messages => JSON.parse(fs.readFileSync(`src/i18n/${language}.json`, "utf8"));
const messages = PSEUDO ? (pseudoMessages(read("en")) as Record<MessageKey, ReturnType<IntlMessageFormat["getAst"]>>) : read(LANGUAGE);

/** A message as the app under test shows it, to find things on the screen whatever its language. */
export const tr = (key: MessageKey, values: Record<string, string | number> = {}): string =>
  new IntlMessageFormat(messages[key], LANGUAGE).format(values) as string;
