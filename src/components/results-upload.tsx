import { useState } from "react";
import { rich, t } from "~/i18n";
import { msg, type Msg } from "~/i18n/message";
import { SpreadsheetError } from "~/lib/import/file";
import { readResults } from "~/lib/import/results";
import { resultsOnly, type Action, type AppState } from "~/state/store";
import { RemarksEditor } from "./remarks-editor";
import { Alert, Button, buttonClass, cx } from "./ui";

export const RESULTS_ACCEPT = ".csv,.tsv,.xlsx,text/csv";

/**
 * Under the Sheet picker while Results is shown: fill the sheet from a
 * completed file, replace it, or go back to the blank form.
 */
export function ResultsUpload({ state, dispatch }: { state: AppState; dispatch(a: Action): void }) {
  const [error, setError] = useState<Msg | null>(null);
  const { results } = state;
  const alone = resultsOnly(state);

  const read = async (file: File | undefined) => {
    if (!file) return;
    try {
      const results = await readResults(file);
      setError(null);
      dispatch({ type: "results", results });
    } catch (e) {
      setError(e instanceof SpreadsheetError ? e.msg : msg("file.notSpreadsheet"));
    }
  };

  return (
    <div className={cx("space-y-3", !alone && "mt-3 border-t border-line-soft pt-3")}>
      <p className="text-sm">
        {results
          ? rich("results.from", {
              n: results.rows.length,
              name: results.filename,
              file: (text) => <span className="font-medium break-words">{text}</span>,
            })
          : t("results.invite")}
      </p>
      {results && <RemarksEditor results={results} dispatch={dispatch} />}
      <label
        className={cx(
          buttonClass("secondary"),
          "w-full cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-accent",
        )}
      >
        {t(results ? "results.replace" : "results.upload")}
        <input
          type="file"
          accept={RESULTS_ACCEPT}
          className="sr-only"
          onChange={(e) => {
            void read(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </label>
      {error && <Alert tone="error">{t(error)}</Alert>}
      {results && !alone && (
        <Button variant="ghost" className="w-full" onClick={() => dispatch({ type: "clearResults" })}>
          {t("results.clear")}
        </Button>
      )}
    </div>
  );
}

/** Above the preview: what in the results file is worth a look before printing. */
export function ResultsWarnings({ warnings, unrelated }: { warnings: Msg[]; unrelated: boolean }) {
  return (
    <>
      {unrelated && <Alert tone="warning">{t("results.unrelated")}</Alert>}
      {warnings.length > 0 && (
        <Alert tone="warning">
          {t("results.toCheck", { n: warnings.length })}
          <ul className="mt-1 list-disc pl-5">
            {warnings.map((w, i) => (
              <li key={i}>{t(w)}</li>
            ))}
          </ul>
        </Alert>
      )}
    </>
  );
}
