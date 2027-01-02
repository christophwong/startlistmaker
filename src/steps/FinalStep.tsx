import { useState } from "react";
import { DayBadge } from "~/components/day-tabs";
import { ArrowIcon } from "~/components/icons";
import { LogosEditor } from "~/components/logos-editor";
import { ResultsUpload, ResultsWarnings } from "~/components/results-upload";
import { SheetColumnsEditor } from "~/components/sheet-columns";
import { PrintSheet, type SheetGuide } from "~/components/start-list/print-sheet";
import { Alert, Button, Field, Segmented, SideCard } from "~/components/ui";
import { YardGuideOptions } from "~/components/yard-guide";
import { t } from "~/i18n";
import { msg } from "~/i18n/message";
import { crewAt, crewOutOfDate, hasNames } from "~/lib/export/crew";
import { downloadBlob, downloadText, SHEET_SUFFIX, toXlsx, type SheetTitle } from "~/lib/export/files";
import { fileBase, toCsv, type SheetKind } from "~/lib/export/table";
import { autoUpTo, guideRows, longestDynamicAp } from "~/lib/export/yards";
import { useStartList } from "~/state/derived";
import { toProjectJson } from "~/state/persist";
import { resultsOnly, resultsUnrelated, type Action, type AppState, type PrintOptions } from "~/state/store";

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange(v: boolean): void }) {
  return (
    <label className="flex min-h-10 items-center gap-2 text-sm">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-4 accent-accent" />
      {label}
    </label>
  );
}

/**
 * The sheet's title lines come from the event header above (name, date,
 * location, edited in place there). A missing one is said here, next to the
 * preview, since it's easy to print without; the note is set here.
 */
function SheetDetails({ state, dispatch }: { state: AppState; dispatch(a: Action): void }) {
  const { event } = state;
  const gaps = (["name", "date", "location"] as const).filter((k) => !event[k]);
  return (
    <SideCard title={t("print.details")}>
      <div className="space-y-3">
        {gaps.length > 0 && (
          <p className="rounded-lg bg-warn-bg px-2.5 py-1.5 text-xs text-warn-fg">
            {t("print.detailsMissing", { details: gaps.map((k) => msg(`print.missing.${k}`)) })}
          </p>
        )}
        <Field
          label={t("print.note")}
          name="sheetNotes"
          value={event.notes}
          maxLength={300}
          placeholder={t("print.notePlaceholder")}
          onChange={(e) => dispatch({ type: "event", patch: { notes: e.target.value } })}
        />
      </div>
    </SideCard>
  );
}

const SHEET_KINDS: SheetKind[] = ["ATHLETES", "JUDGES", "SAFETY", "RESULTS"];

export function FinalStep({ state, dispatch }: { state: AppState; dispatch(a: Action): void }) {
  const { table, issues, rows, columns, results } = useStartList(state);
  const [excel, setExcel] = useState<"idle" | "busy" | "failed">("idle");
  const { settings, print } = state;
  const alone = resultsOnly(state);
  const type = results?.type ?? settings.type;
  // A two-day form prints and exports the day on screen, named (in English) on the sheet and in the file names.
  const dayName = state.twoDay ? `Day ${state.day}` : "";
  const event = { ...state.event, name: [state.event.name, dayName].filter(Boolean).join(" · ") };
  const title: SheetTitle = { type, ...event };
  // A results file is often a "-results" download already.
  const file = state.source?.filename ?? state.results?.filename.replace(/[\s_-]*results?(?=\.[^.]+$)/i, "");
  const base =
    fileBase([state.event.name || file?.replace(/\.[^.]+$/, ""), dayName].filter(Boolean).join(" ")) + SHEET_SUFFIX[print.sheet];
  const setPrint = (patch: Partial<PrintOptions>) => dispatch({ type: "print", patch });
  // The start list's warnings don't matter once the dives are done.
  const problems = results ? [] : issues.filter((i) => i.severity !== "info");

  const downloadExcel = async () => {
    setExcel("busy");
    try {
      downloadBlob(`${base}.xlsx`, await toXlsx(table, title));
      setExcel("idle");
    } catch {
      setExcel("failed");
    }
  };

  const starts = table.rows.filter((r) => r.kind === "START").length;
  const named = rows.filter((r) => r.kind === "START" && Object.values(crewAt(state.crew, r)).some(Boolean)).length;
  const crewSheet = print.sheet === "JUDGES" || print.sheet === "SAFETY";
  const pool = type === "POOL";
  const { yardGuide } = print;
  const upTo = autoUpTo(longestDynamicAp(rows), yardGuide.lengthYd);
  const guide: SheetGuide | null =
    pool && yardGuide.sheets.includes(print.sheet)
      ? { place: yardGuide.place, rows: guideRows(yardGuide.lengthYd, yardGuide.upToYd ?? upTo) }
      : null;

  return (
    <div className="space-y-6">
      <div className="no-print space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0 flex-1 basis-80">
            <h2 className="flex items-center gap-2 text-lg font-bold tracking-tight">
              {t("print.title")} {state.twoDay && <DayBadge day={state.day} />}
            </h2>
            <p className="text-sm text-muted tabular-nums">{t(results ? "count.results" : "count.starts", { n: starts })}</p>
          </div>
        </div>

        {crewSheet && crewOutOfDate(state.crew, rows) && <Alert tone="warning">{t("print.crewChanged")}</Alert>}
        {problems.length > 0 && (
          <Alert tone="warning">
            {t("print.warnings", { n: problems.length })}{" "}
            <button type="button" className="font-semibold underline underline-offset-2" onClick={() => dispatch({ type: "step", step: "list" })}>
              {t("print.seeWarnings")}
            </button>
            <ul className="mt-1 list-disc pl-5">
              {problems.map((i, n) => (
                <li key={n}>{t(i.msg)}</li>
              ))}
            </ul>
          </Alert>
        )}
        {results && <ResultsWarnings warnings={results.warnings} unrelated={resultsUnrelated(state, results)} />}
        {excel === "failed" && <Alert tone="error">{t("print.excelError")}</Alert>}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[300px_minmax(0,1fr)] print:block">
        {/* Two columns of cards between md and lg, so the sheet isn't pushed far down. */}
        <aside
          aria-label={t("print.options")}
          className="no-print space-y-4 md:grid md:grid-cols-2 md:items-start md:gap-4 md:space-y-0 lg:block lg:space-y-4"
        >
          <SheetDetails state={state} dispatch={dispatch} />
          <SideCard title={t(alone ? "print.results" : "print.sheet")}>
            {/* The other sheets need a start list. */}
            {!alone && (
              <>
                <Segmented
                  label={t("print.sheetLabel")}
                  hideLabel
                  name="sheet"
                  options={SHEET_KINDS.map((k) => ({ value: k, label: t("print.sheetName", { sheet: k }) }))}
                  value={print.sheet}
                  onChange={(v) => setPrint({ sheet: v as SheetKind })}
                />
                {!results && <p className="mt-2 text-xs text-muted">{t(`print.hint.${print.sheet}`)}</p>}
              </>
            )}
            {print.sheet === "RESULTS" && <ResultsUpload state={state} dispatch={dispatch} />}
            {crewSheet && (
              <div className="mt-3 border-t border-line-soft pt-3">
                <p className="text-sm">
                  {hasNames(state.crew)
                    ? t("print.namesSet", { named, n: starts })
                    : t(print.sheet === "JUDGES" ? "print.noNamesJudge" : "print.noNames")}
                </p>
                <Button
                  variant={print.sheet === "SAFETY" && !hasNames(state.crew) ? "primary" : "secondary"}
                  className="mt-2 w-full"
                  onClick={() => dispatch({ type: "step", step: "officials" })}
                >
                  {t(hasNames(state.crew) ? "print.editNames" : "print.setNames")} <ArrowIcon />
                </Button>
              </div>
            )}
          </SideCard>
          <SideCard title={t("print.output")}>
            <div className="grid grid-cols-2 gap-2">
              <Button className="col-span-2" onClick={() => window.print()}>
                {t("print.print")}
              </Button>
              <Button variant="secondary" className="px-2 whitespace-nowrap" onClick={() => downloadText(`${base}.csv`, toCsv(table), "text/csv;charset=utf-8")}>
                {t("print.csv")}
              </Button>
              <Button variant="secondary" className="px-2 whitespace-nowrap" disabled={excel === "busy"} onClick={() => void downloadExcel()}>
                {t(excel === "busy" ? "print.excelBusy" : "print.excel")}
              </Button>
            </div>
            <p className="mt-3 text-xs text-muted">{t("print.pdfHint")}</p>
            <div className="mt-3 border-t border-line-soft pt-3">
              <Button
                variant="ghost"
                className="w-full"
                title={t("common.saveProjectHint")}
                onClick={() => downloadText(`${base}.startlist.json`, toProjectJson(state), "application/json")}
              >
                {t("common.saveProject")}
              </Button>
            </div>
          </SideCard>
          <SideCard title={t("print.onSheet")}>
            <SheetColumnsEditor columns={columns} print={print} setPrint={setPrint} />
            {!results && (
              <div className="mt-3 border-t border-line-soft pt-2">
                <Toggle label={t("print.pageBreaks")} checked={print.pageBreakAtBreaks} onChange={(v) => setPrint({ pageBreakAtBreaks: v })} />
              </div>
            )}
            {pool && (
              <div className="mt-2 border-t border-line-soft pt-2">
                <YardGuideOptions guide={print.yardGuide} sheet={print.sheet} autoUpTo={upTo} onChange={(yardGuide) => setPrint({ yardGuide })} />
              </div>
            )}
          </SideCard>
          <SideCard title={t("print.logos")} className="md:col-span-2">
            <LogosEditor logos={state.logos} saved={state.savedLogos} sheet={print.sheet} dispatch={dispatch} />
          </SideCard>
        </aside>

        {/* The preview is also what gets printed: a white page in both themes, in English in every language. */}
        <div className="min-w-0 overflow-x-auto rounded-xl bg-sunken p-1.5 ring-1 ring-line sm:p-6 print:overflow-visible print:rounded-none print:bg-transparent print:p-0 print:ring-0">
          <div lang="en" className="print-area mx-auto rounded-lg bg-white p-3 shadow-md sm:rounded-none sm:p-8 print:p-0 print:shadow-none">
            <PrintSheet
              {...event}
              type={type}
              table={table}
              pageBreakAtBreaks={print.pageBreakAtBreaks}
              logos={state.logos}
              guide={guide}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
