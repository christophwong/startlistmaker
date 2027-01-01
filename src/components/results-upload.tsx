import { useState } from "react";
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
  const [error, setError] = useState<string | null>(null);
  const { results } = state;
  const alone = resultsOnly(state);

  const read = async (file: File | undefined) => {
    if (!file) return;
    try {
      const results = await readResults(file);
      setError(null);
      dispatch({ type: "results", results });
    } catch (e) {
      setError(e instanceof SpreadsheetError ? e.message : "This isn't a CSV or Excel file.");
    }
  };

  return (
    <div className={cx("space-y-3", !alone && "mt-3 border-t border-line-soft pt-3")}>
      <p className="text-sm">
        {results ? (
          <>
            {results.rows.length} result{results.rows.length === 1 ? "" : "s"} from{" "}
            <span className="font-medium break-words">{results.filename}</span>. You can edit the remarks here. To correct anything
            else, change the file and upload it again; its remarks then replace the ones you typed.
          </>
        ) : (
          "Competition over? Fill in the RP, Result, Remark and Points columns of the CSV or Excel download, then upload it to print the finished results."
        )}
      </p>
      {results && <RemarksEditor results={results} dispatch={dispatch} />}
      <label
        className={cx(
          buttonClass("secondary"),
          "w-full cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-accent",
        )}
      >
        {results ? "Replace the results file" : "Upload filled-in results"}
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
      {error && <Alert tone="error">{error}</Alert>}
      {results && !alone && (
        <Button variant="ghost" className="w-full" onClick={() => dispatch({ type: "clearResults" })}>
          Back to the blank form
        </Button>
      )}
    </div>
  );
}

/** Above the preview: what in the results file is worth a look before printing. */
export function ResultsWarnings({ warnings, unrelated }: { warnings: string[]; unrelated: boolean }) {
  return (
    <>
      {unrelated && (
        <Alert tone="warning">
          None of these results match a start on the current start list. Check that the event name, date and location above are
          the right ones for this file.
        </Alert>
      )}
      {warnings.length > 0 && (
        <Alert tone="warning">
          {warnings.length} thing{warnings.length === 1 ? "" : "s"} to check in the results file.
          <ul className="mt-1 list-disc pl-5">
            {warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </Alert>
      )}
    </>
  );
}
