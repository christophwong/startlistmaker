import { setLanguage, t, useLanguage } from "~/i18n";
import { LANGUAGES } from "~/i18n/languages";
import { CheckIcon } from "./icons";
import { cx } from "./ui";

/** On a translation that's still collecting feedback. */
export const BetaTag = () => (
  <span className="rounded-md bg-accent-soft px-1.5 py-0.5 text-[11px] leading-none font-semibold text-accent">{t("header.languageBeta")}</span>
);

/** The app's languages, each in its own name so it can be found from any other. */
export function LanguageList({ onPicked }: { onPicked(): void }) {
  const current = useLanguage();
  return (
    <ul>
      {LANGUAGES.map(({ id, name, beta }) => (
        <li key={id}>
          <button
            type="button"
            lang={id}
            aria-current={id === current || undefined}
            onClick={() => void setLanguage(id, true).then(onPicked, () => alert(t("header.languageError")))}
            className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left font-medium hover:bg-sunken sm:min-h-9"
          >
            <CheckIcon className={cx(id !== current && "invisible")} /> {name} {beta && <BetaTag />}
          </button>
        </li>
      ))}
    </ul>
  );
}
