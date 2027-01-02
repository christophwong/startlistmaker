import { useState } from "react";
import { DayBadge } from "~/components/day-tabs";
import { ArrowIcon, SortIcon } from "~/components/icons";
import { MissingColumnsCard } from "~/components/missing-columns";
import { Modal } from "~/components/modal";
import { NotOnList } from "~/components/not-on-list";
import { IssueBanner, laneKind, showLaneColumn, SORT_COLUMNS, StartListRows, type StartListActions } from "~/components/start-list/rows";
import { ORDER_KEYS, ScheduleCard } from "~/components/start-list/settings";
import { Alert, Button } from "~/components/ui";
import { useMediaQuery } from "~/components/use-media-query";
import { rich, t } from "~/i18n";
import { insertBreakAfter, moveEntry, moveEntryTo, removeBreak, updateBreak, type ColumnKey, type Entry } from "~/lib/startlist";
import { formatClock } from "~/lib/time";
import { breakSchema, fieldErrors, type FieldErrors } from "~/lib/validation";
import { useStartList } from "~/state/derived";
import { missingColumns, notOnList, type Action, type AppState, type Settings } from "~/state/store";

export function ListStep({ state, dispatch, onColumns }: { state: AppState; dispatch(a: Action): void; onColumns(): void }) {
  // The table from md; the settings column beside it from lg (a dialog below that).
  const wide = useMediaQuery("(min-width: 768px)");
  const roomy = useMediaQuery("(min-width: 1024px)");
  // The form remounts on save (new defaults); keep "More settings" as it was.
  const [moreOpen, setMoreOpen] = useState(false);
  // Below lg the settings open in a dialog.
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [breakErrors, setBreakErrors] = useState<Record<string, FieldErrors>>({});
  const [sorted, setSorted] = useState<{ column: ColumnKey | null; dir: "ASC" | "DESC" }>({ column: null, dir: "ASC" });
  // Starts whose AP was typed here since the last sort.
  const [apEdited, setApEdited] = useState<ReadonlySet<string>>(new Set());
  const { settings } = state;
  const { starts, rows, issues } = useStartList(state);
  const fmt = (t: number) => formatClock(t, settings.timeFormat);
  const listed = rows.filter((r) => r.kind === "START");
  const disciplines = new Set(listed.map((r) => r.start.discipline)).size;
  const missing = missingColumns(state).length > 0;
  const waiting = notOnList(state);
  const day = state.twoDay ? state.day : undefined;

  const edit = (fn: (entries: Entry[], newId: string) => Entry[]) => dispatch({ type: "entries", edit: fn });
  const actions: StartListActions = {
    move: (id, direction) => edit((list) => moveEntry(list, id, direction)),
    moveTo: (id, target) => edit((list) => moveEntryTo(list, id, list.findIndex((e) => e.id === target))),
    addBreak: (id) => edit((list, newId) => insertBreakAfter(list, id, newId, 15)),
    saveBreak: (id, form) => {
      const result = breakSchema.safeParse(Object.fromEntries(form));
      setBreakErrors(result.success ? {} : { [id]: fieldErrors(result.error) });
      if (result.success) edit((list) => updateBreak(list, id, result.data));
    },
    removeBreak: (id) => edit((list) => removeBreak(list, id)),
    removeStart: (startId) => dispatch({ type: "removeStart", startId }),
    editAp: (startId, ap) => {
      setApEdited(new Set([...apEdited, startId]));
      dispatch({ type: "editAp", startId, ap });
    },
  };

  // No "are you sure?": each of these can be undone from the notice they show.
  const sortBy = (column: ColumnKey, dir?: "ASC" | "DESC") => {
    const next = dir ?? (sorted.column === column && sorted.dir === "ASC" ? "DESC" : "ASC");
    setSorted({ column, dir: next });
    setApEdited(new Set());
    dispatch({ type: "sortColumn", column, dir: next });
  };
  const resort = (next?: Settings) => {
    setSorted({ column: null, dir: "ASC" });
    setApEdited(new Set());
    setSettingsOpen(false);
    dispatch({ type: "generate", settings: next });
  };

  const summary = [
    listed.length === starts.length ? t("count.starts", { n: starts.length }) : t("list.someStarts", { listed: listed.length, n: starts.length }),
    disciplines > 0 && t("count.disciplines", { n: disciplines }),
    listed.length > 0 && `${t("term.ot")} ${[...new Set([listed[0], listed[listed.length - 1]].map((r) => fmt(r.ot)))].join("–")}`,
  ].filter(Boolean);

  const side = (
    <ScheduleCard
      // Remounted when the order settings change (re-sort, undo, another day), not while timing is typed.
      key={`${state.day}-${settings.type}-${JSON.stringify(ORDER_KEYS.map((k) => settings[k]))}`}
      values={settings}
      maxStarts={state.maxStarts}
      manualOrder={state.manualOrder}
      onTiming={(next) => dispatch({ type: "settings", settings: next })}
      onResort={resort}
      moreOpen={moreOpen}
      onMoreToggle={setMoreOpen}
    />
  );

  const settingsButton = (
    <Button variant="secondary" onClick={() => setSettingsOpen(true)} aria-haspopup="dialog">
      {t("list.settings")}
    </Button>
  );

  // No list yet (athletes typed in by hand, or every start was fixed later): one button builds it.
  const unbuilt = !missing && state.entries.length === 0;

  return (
    <div>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <section aria-label={t("list.starts")} className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-bold tracking-tight">
                {t("list.title")} {state.twoDay && <DayBadge day={state.day} />}
              </h2>
              {!missing && <p className="text-sm text-muted tabular-nums">{summary.join(" · ")}</p>}
            </div>
            {!missing && (
              <div className="flex flex-wrap gap-2">
                {wide && !roomy && settingsButton}
                {wide && (
                  <Button
                    variant={state.manualOrder ? "primary" : "secondary"}
                    onClick={() => resort()}
                    title={t("list.resortHint")}
                  >
                    <SortIcon /> {t("list.resort")}
                  </Button>
                )}
                {wide && (
                  <Button variant="secondary" onClick={() => dispatch({ type: "step", step: "final" })}>
                    {t("tabs.print")} <ArrowIcon />
                  </Button>
                )}
              </div>
            )}
          </div>

          {missing && <MissingColumnsCard state={state} dispatch={dispatch} onColumns={onColumns} />}

          {!missing && !wide && (
            <div className="flex gap-2">
              <label className="flex min-h-11 min-w-0 flex-1 items-center gap-1.5 rounded-lg bg-surface px-2.5 text-sm text-muted ring-1 ring-line-strong">
                {t("list.sort")}
                <select
                  value={sorted.column ?? ""}
                  onChange={(e) => e.target.value && sortBy(e.target.value as ColumnKey, "ASC")}
                  className="min-w-0 flex-1 bg-transparent font-semibold text-ink"
                >
                  <option value="">{t("list.sortBySettings")}</option>
                  {SORT_COLUMNS.map((c) => (
                    <option key={c.key} value={c.key}>
                      {t(c.label)}
                    </option>
                  ))}
                </select>
              </label>
              <Button variant="secondary" onClick={() => resort()} aria-label={t("list.resort")} title={t("list.resortHintPhone")} className="px-3">
                <SortIcon className="size-5" />
              </Button>
              {settingsButton}
            </div>
          )}

          {state.demo && (
            <Alert className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              {t("list.demo")}
              <button
                type="button"
                className="font-semibold text-accent underline-offset-2 hover:underline"
                onClick={() => dispatch({ type: "step", step: "start" })}
              >
                {t("list.ownFile")}
              </button>
            </Alert>
          )}

          {!missing && <NotOnList waiting={waiting} type={settings.type} day={day} dispatch={dispatch} />}

          {/* Starts waiting to be added are in the tray above, so the banner leaves them out. */}
          {!missing && <IssueBanner issues={issues.filter((i) => i.code !== "UNSCHEDULED")} />}

          {unbuilt && starts.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface p-4 ring-1 ring-line">
              <p>{t("list.ready", { n: starts.length })}</p>
              <Button onClick={() => resort()}>{t("list.build")}</Button>
            </div>
          )}

          {!missing && (
            <StartListRows
              wide={wide}
              rows={rows}
              issues={issues}
              timeFormat={settings.timeFormat}
              showLane={showLaneColumn(settings)}
              laneKind={laneKind(settings)}
              sort={{ ...sorted, onSort: (c) => sortBy(c) }}
              breakErrors={breakErrors}
              apEdited={apEdited}
              actions={actions}
            />
          )}
          {!missing &&
            (rows.length === 0 ? (
              unbuilt &&
              starts.length === 0 && (
                <p className="text-sm text-muted">
                  {rich("list.empty", {
                    link: (text) => (
                      <button type="button" className="font-semibold text-accent underline" onClick={() => dispatch({ type: "step", step: "data" })}>
                        {text}
                      </button>
                    ),
                  })}
                </p>
              )
            ) : (
              <p className="text-[13px] text-muted">{t(wide ? "list.hint" : "list.hintPhone")}</p>
            ))}
        </section>

        {roomy && !missing && (
          <aside aria-label={t("list.settingsLabel")} className="space-y-4">
            {side}
          </aside>
        )}
      </div>

      {!roomy && (
        <Modal open={settingsOpen} onClose={() => setSettingsOpen(false)} title={t("list.settings")} className="w-[min(26rem,calc(100vw-2rem))]">
          <div className="space-y-4">{side}</div>
        </Modal>
      )}
      {!wide && !missing && (
        <div className="no-print sticky bottom-0 z-30 -mx-4 mt-6 border-t border-line bg-surface px-4 pt-3 sm:-mx-6 sm:px-6 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <Button className="min-h-12 w-full" onClick={() => dispatch({ type: "step", step: "final" })}>
            {t("tabs.print")} <ArrowIcon />
          </Button>
        </div>
      )}
    </div>
  );
}
