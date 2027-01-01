import fs from "node:fs";
import { IntlMessageFormat } from "intl-messageformat";
import type { MessageKey } from "../../src/i18n/message";
import { pseudoMessages } from "../pseudo";

/** The app under test was built in the made-up language (playwright.pseudo.config.ts). */
export const PSEUDO = process.env.PSEUDO === "1";

const en: Record<MessageKey, string> = JSON.parse(fs.readFileSync("src/i18n/en.json", "utf8"));
const messages = PSEUDO ? (pseudoMessages(en) as Record<MessageKey, ReturnType<IntlMessageFormat["getAst"]>>) : en;

/** A message as the app under test shows it, to find things on the screen whatever its language. */
export const tr = (key: MessageKey, values: Record<string, string | number> = {}): string =>
  new IntlMessageFormat(messages[key], "en-US").format(values) as string;
