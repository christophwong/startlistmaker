import { useState, type DragEvent } from "react";
import { DemoPicker } from "~/components/demo-picker";
import { FileUploadIcon, UploadIcon } from "~/components/icons";
import { RESULTS_ACCEPT } from "~/components/results-upload";
import { SampleDownloads } from "~/components/sample-downloads";
import { Alert, Button, cx } from "~/components/ui";
import { t } from "~/i18n";
import { msg, UserError, type MessageKey, type Msg } from "~/i18n/message";
import { parsePasted, readSpreadsheet, type SheetTable, type Workbook } from "~/lib/import/file";
import { findResults, readResults } from "~/lib/import/results";
import { loadSample, type SampleKind, type SampleStarts } from "~/samples";
import { fromProjectJson, ProjectError } from "~/state/persist";
import type { Action, AppState } from "~/state/store";

const MAX_PROJECT_BYTES = 20 * 1024 * 1024;

const link = "font-medium text-accent underline-offset-4 hover:underline";

/** Day 1 of the first rows of src/samples/depth-2day.csv, cut to the columns that matter. English, like the files the app reads. */
const EXAMPLE_HEADERS = ["Name", "Discipline", "AP", "Dive Time", "PB"];
const EXAMPLE_ROWS = [
  ["Jonah Ibarra", "CWTB", "42", "0:01:27", "47"],
  ["Yuki Castell", "CWTB", "24", "0:00:48", "26"],
  ["Clara Varga", "FIM", "24", "0:01:37", "28"],
];

/** The columns the app reads, as chips above the example: [label, required]. */
const FIELDS: [MessageKey, boolean][] = [
  ["home.field.name", true],
  ["home.field.discipline", true],
  ["home.field.ap", true],
  ["home.field.gender", false],
  ["home.field.country", false],
  ["home.field.diveTime", false],
  ["home.field.pb", false],
  ["home.field.email", false],
  ["home.field.emergency", false],
];
const STEPS: MessageKey[] = ["home.step1", "home.step2", "home.step3"];

/** What to tell the user about a file or paste that couldn't be read. */
const problem = (e: unknown, other: MessageKey): Msg => (e instanceof UserError ? e.msg : msg(other));

/** The home page: the calls to action, then what the file needs with an example. The full how-to is in Help. */
export function StartStep({ dispatch, onHelp }: { dispatch(a: Action): void; onHelp(): void }) {
  const [error, setError] = useState<Msg | null>(null);
  const [dragging, setDragging] = useState(false);
  const [showPaste, setShowPaste] = useState(false);
  const [paste, setPaste] = useState("");
  // The demo picker, open with this type preselected.
  const [picking, setPicking] = useState<SampleKind | null>(null);

  const accept = (filename: string, table: SheetTable | Workbook) => {
    if (!table.rows.length) return setError(msg("file.noAthletes"));
    setError(null);
    // Results dropped in the sign-ups box: read as sign-ups, an athlete's two dives would count as a resubmission.
    const results = findResults(filename, table);
    if (results) return dispatch({ type: "results", results });
    const sheets = "sheets" in table ? { sheets: table.sheets, sheet: table.sheet } : {};
    dispatch({ type: "load", filename, table: { headers: table.headers, rows: table.rows }, ...sheets });
  };
  const readFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      if (file.name.toLowerCase().endsWith(".json")) {
        if (file.size > MAX_PROJECT_BYTES) throw new ProjectError(msg("project.tooLarge"));
        const state: AppState = fromProjectJson(await file.text());
        setError(null);
        return dispatch({ type: "restore", state });
      }
      accept(file.name, await readSpreadsheet(file));
    } catch (e) {
      setError(problem(e, "file.notSpreadsheet"));
    }
  };
  const readResultsFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const results = await readResults(file);
      setError(null);
      dispatch({ type: "results", results });
    } catch (e) {
      setError(problem(e, "file.notSpreadsheet"));
    }
  };
  const readPaste = () => {
    try {
      accept(t("home.pastedName"), parsePasted(paste));
    } catch (e) {
      setError(problem(e, "file.pasteUnreadable"));
    }
  };
  const demo = async (kind: SampleKind, starts: SampleStarts) => {
    setPicking(null);
    try {
      const sample = await loadSample(kind, starts);
      dispatch({ type: "demo", filename: sample.filename, table: sample.table, event: sample.event });
    } catch {
      setError(msg("file.sampleUnreadable"));
    }
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    void readFile(e.dataTransfer.files[0]);
  };

  const fileInput = (label: string, accept: string, read = readFile) => (
    <input
      type="file"
      accept={accept}
      className="sr-only"
      aria-label={label}
      onChange={(e) => {
        void read(e.target.files?.[0]);
        e.target.value = "";
      }}
    />
  );
  const secondary = "inline-flex min-h-11 items-center justify-center rounded-lg bg-surface px-2 py-0.5 text-center text-sm font-semibold ring-1 ring-line hover:bg-sunken";

  return (
    <div className="space-y-12 py-4 sm:py-10">
      {/* Phone: headline, upload, then the steps. From md: headline and steps on the left, upload on the right. */}
      <div className="grid items-start gap-x-10 gap-y-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] md:grid-rows-[auto_1fr]">
        <section className="md:pt-3">
          <h1 className="text-[32px] leading-[1.08] font-bold tracking-tight sm:text-[44px]">{t("home.title")}</h1>
        </section>
        <div className="space-y-3 md:col-start-2 md:row-span-2 md:row-start-1">
          <div className="rounded-2xl bg-surface p-3 shadow-lg shadow-ink/5 ring-1 ring-line">
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              className={cx(
                "flex cursor-pointer flex-col items-center justify-center gap-3.5 rounded-xl border-2 border-dashed px-4 py-9 text-center",
                dragging ? "border-accent bg-accent-soft" : "border-line-strong bg-page hover:border-accent",
              )}
            >
              <FileUploadIcon className="size-10 text-muted" />
              {/* Nothing to drop on a phone. */}
              <span className="hidden text-[17px] font-semibold sm:block">{t("home.drop")}</span>
              <span className="inline-flex min-h-12 items-center gap-2 rounded-[10px] bg-accent px-4 py-1.5 font-semibold text-on-accent sm:px-5">
                <UploadIcon className="hidden size-5 sm:block" />
                {t("home.upload")}
              </span>
              <span className="text-[13px] text-muted">{t("home.uploadHint")}</span>
              {fileInput(t("home.uploadLabel"), ".csv,.tsv,.xlsx,.json,text/csv")}
            </label>
            <div className="grid grid-cols-3 gap-2 pt-3">
              <button type="button" className={secondary} aria-expanded={showPaste} onClick={() => setShowPaste(!showPaste)}>
                {t("home.paste")}
              </button>
              <button type="button" className={secondary} onClick={() => dispatch({ type: "blank" })}>
                {t("home.byHand")}
              </button>
              <label className={cx(secondary, "cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-accent")}>
                {t("home.openProject")}
                {fileInput(t("home.openProjectLabel"), ".json,application/json")}
              </label>
            </div>
            {showPaste && (
              <div className="space-y-2 pt-3">
                <textarea
                  value={paste}
                  onChange={(e) => setPaste(e.target.value)}
                  rows={5}
                  autoFocus
                  aria-label={t("home.pasteLabel")}
                  className="block w-full rounded-lg border-0 bg-field p-2 font-mono text-xs ring-1 ring-line-strong"
                  placeholder={t("home.pastePlaceholder")}
                />
                <Button size="sm" onClick={readPaste} disabled={!paste.trim()}>
                  {t("home.pasteRead")}
                </Button>
              </div>
            )}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-line-soft pt-3">
              <div>
                <p className="text-sm font-semibold">{t("home.over")}</p>
                <p className="text-[13px] text-muted">{t("home.overHint")}</p>
              </div>
              <label className={cx(secondary, "cursor-pointer px-3.5 has-focus-visible:outline-2 has-focus-visible:outline-accent")}>
                {t("home.uploadResults")}
                {fileInput(t("home.uploadResultsLabel"), RESULTS_ACCEPT, readResultsFile)}
              </label>
            </div>
          </div>

          {error && <Alert tone="error">{t(error)}</Alert>}

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-break-bg px-4 py-3.5 text-break-fg">
            <p className="font-semibold">{t("home.demo")}</p>
            <div className="flex gap-2">
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => setPicking("depth")}
                className="min-h-10 rounded-lg bg-break-fg px-3.5 text-sm font-semibold text-break-bg hover:opacity-90"
              >
                {t("home.demoDepth")}
              </button>
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => setPicking("pool")}
                className="min-h-10 rounded-lg px-3.5 text-sm font-semibold ring-1 ring-break-fg/40 hover:bg-break-fg/10"
              >
                {t("home.demoPool")}
              </button>
            </div>
          </div>
          <DemoPicker
            key={picking ?? "closed"}
            open={!!picking}
            initialKind={picking ?? "depth"}
            onClose={() => setPicking(null)}
            onOpen={(kind, starts) => void demo(kind, starts)}
          />
        </div>

        <section aria-label={t("home.steps")} className="space-y-4 md:col-start-1 md:row-start-2">
          <ol className="space-y-2.5">
            {STEPS.map((step, i) => (
              <li key={step} className="flex items-center gap-3">
                <span className="grid size-[26px] shrink-0 place-items-center rounded-full bg-accent-soft text-[13px] font-bold text-accent">
                  {i + 1}
                </span>
                {t(step)}
              </li>
            ))}
          </ol>
          <button type="button" className={cx(link, "text-sm")} onClick={onHelp}>
            {t("home.howItWorks")}
          </button>
        </section>
      </div>

      <section className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-xl font-bold tracking-tight">{t("home.needs")}</h2>
          <span className="text-sm text-muted">
            {t("home.templates")} <SampleDownloads />
          </span>
        </div>
        <ul className="flex flex-wrap gap-2" aria-label={t("home.fields")}>
          {FIELDS.map(([label, required]) => (
            <li key={label} className="inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-1.5 text-sm ring-1 ring-line">
              {t(label)}
              {required && <span className="text-xs font-semibold text-err-fg">{t("home.required")}</span>}
            </li>
          ))}
        </ul>
        {/* Focusable so a keyboard can scroll it sideways on a phone. */}
        <div
          tabIndex={0}
          role="region"
          aria-label={t("home.example")}
          className="overflow-x-auto rounded-xl bg-surface ring-1 ring-line focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          <table className="w-full text-sm whitespace-nowrap tabular-nums">
            <thead className="border-b border-line text-xs font-semibold tracking-wide text-muted uppercase">
              <tr>
                {EXAMPLE_HEADERS.map((h) => (
                  <th key={h} scope="col" className="px-4 py-2.5 text-left">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {EXAMPLE_ROWS.map((row) => (
                <tr key={row[0]} className="border-t border-line-soft">
                  {row.map((cell, i) => (
                    <td key={i} className={cx("px-4 py-2.5", i === 0 && "font-semibold", i === 1 && "font-mono text-[13px]")}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
