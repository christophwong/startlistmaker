import { useMemo } from "react";
import { MappingTable, MissingColumns, ResultCard } from "~/components/import-preview";
import { Modal } from "~/components/modal";
import { Segmented, SideCard } from "~/components/ui";
import { t } from "~/i18n";
import type { CompetitionType } from "~/lib/disciplines";
import type { FieldKey } from "~/lib/import/columns";
import { countsLine, detectMaxStarts, disciplineCounts } from "~/lib/import/detect";
import { commonWarnings } from "~/lib/import/rows";
import { formDays, missingColumns, parsedRows, type Action, type AppState } from "~/state/store";

/**
 * How the file's columns are read, beside the list. Every change re-reads the
 * file and the list behind the panel follows; rows edited by hand keep their
 * edits, and Undo takes a change back.
 */
export function ColumnsDrawer({ state, dispatch, open, onClose }: { state: AppState; dispatch(a: Action): void; open: boolean; onClose(): void }) {
  const source = state.source;
  const byDay = formDays(source);
  const dayNumbers = byDay ? ([1, 2] as const) : ([1] as const);
  const parsed = useMemo(
    () => (source ? dayNumbers.map((d) => parsedRows(state, d)) : []),
    [source, state.mapping, state.settings.type],
  );
  if (!source) return null;
  const maxStarts = detectMaxStarts(state.mapping);
  const missing = missingColumns(state).map((m) => m.label);
  const counts = countsLine(disciplineCounts(source.table.rows, state.mapping));
  const required = new Set<FieldKey>(["firstName", "lastName", "fullName", "s1Discipline", "s1Ap", ...(byDay ? (["s2Discipline", "s2Ap"] as const) : [])]);

  const setColumn = (column: number, key: FieldKey | undefined) => {
    const mapping = { ...state.mapping };
    // A column is used for one field, and a field reads one column: choosing it here moves it.
    for (const k of Object.keys(mapping) as FieldKey[]) if (mapping[k] === column) delete mapping[k];
    if (key) mapping[key] = column;
    dispatch({ type: "mapping", mapping });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      side
      title={t("columns.title")}
      description={`${source.filename} · ${t("columns.summary", { rows: source.table.rows.length, columns: source.table.headers.length })}`}
    >
      <div className="space-y-4">
        <SideCard title={t("columns.competition")}>
          <div className="space-y-3">
            {source.sheets && source.sheets.length > 1 && (
              <label className="block text-sm">
                <span className="mb-1 block font-medium">{t("columns.sheet")}</span>
                <select
                  value={source.sheet}
                  onChange={(e) => dispatch({ type: "sheet", name: e.target.value })}
                  className="block min-h-10 w-full rounded-lg border-0 bg-field px-2 ring-1 ring-line-strong"
                >
                  {source.sheets.map((s) => (
                    <option key={s.name} value={s.name}>
                      {t("columns.sheetOption", { sheet: s.name, rows: s.table.rows.length })}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <Segmented
              key={state.settings.type} // re-detected when a discipline column changes
              label={t("columns.type")}
              name="competition"
              defaultValue={state.settings.type}
              onChange={(v) => dispatch({ type: "competition", competition: v as CompetitionType })}
              options={(["DEPTH", "POOL"] as const).map((type) => ({ value: type, label: t("type.name", { type }) }))}
            />
            <p className="text-xs text-muted">
              {counts ? t("columns.detected", { counts }) : t("columns.noDisciplines")}{" "}
              {byDay ? t("columns.perDay") : t("columns.perAthlete", { n: maxStarts })}
            </p>
          </div>
        </SideCard>
        <MissingColumns labels={missing} />
        <MappingTable
          key={source.sheet ?? ""}
          headers={source.table.headers}
          rows={source.table.rows}
          mapping={state.mapping}
          inferred={state.inferred}
          byDay={byDay}
          required={required}
          showUnusedFirst={missing.length > 0}
          onChange={setColumn}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          {dayNumbers.map((d) => (
            <ResultCard key={d} rows={parsed[d - 1]} common={commonWarnings(parsed[d - 1])} day={byDay ? d : undefined} />
          ))}
        </div>
      </div>
    </Modal>
  );
}
