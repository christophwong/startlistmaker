import { useState, type ReactNode } from "react";
import { DayBadge } from "~/components/day-tabs";
import { ArrowIcon } from "~/components/icons";
import { Alert, cx, SideCard } from "~/components/ui";
import { rich, t } from "~/i18n";
import { msg, msgId, type Msg } from "~/i18n/message";
import { FIELD_KEYS, fieldName, slotName, type FieldKey, type Mapping } from "~/lib/import/columns";
import { hasMsg, type ParsedRow } from "~/lib/import/rows";
import type { Day } from "~/lib/registrations";

/** How the file's columns are read, and what that gives, in the Columns panel. */

type RowStatus = "ready" | "error" | "skipped";

const rowStatus = (p: ParsedRow): RowStatus => (p.draft ? "ready" : p.errors.length ? "error" : "skipped");

/** Banner for required fields with no column: every row would fail. */
export function MissingColumns({ labels }: { labels: Msg[] }) {
  if (!labels.length) return null;
  return <Alert tone="error">{rich("columns.missing", { fields: labels })}</Alert>;
}

/**
 * One line per column in the file: its header, what it's used as (a select)
 * and its first value. Columns that aren't used are folded away until asked
 * for (or until a required field has no column).
 */
export function MappingTable({
  headers,
  rows,
  mapping,
  byDay,
  required,
  showUnusedFirst,
  inferred,
  onChange,
}: {
  headers: string[];
  rows: string[][];
  mapping: Mapping;
  /** Fields whose column was found by its values (the header wasn't recognised). */
  inferred?: readonly FieldKey[];
  /** The form has one section per day: "Day 2 – AP" instead of "Start 2 – AP". */
  byDay: boolean;
  /** Fields every row needs (labelled "Required" under the select). */
  required: ReadonlySet<FieldKey>;
  /** Start with the unused columns showing. */
  showUnusedFirst: boolean;
  /** `key` undefined means "Not used". */
  onChange(column: number, key: FieldKey | undefined): void;
}) {
  const [showUnused, setShowUnused] = useState(showUnusedFirst);
  const keyOf = (i: number) => FIELD_KEYS.find((k) => mapping[k] === i);
  const firstValue = (i: number) => String(rows.find((r) => String(r[i] ?? "").trim())?.[i] ?? "").trim();
  const columns = headers.map((h, i) => ({ i, header: h.trim() || t("common.columnN", { n: i + 1 }), key: keyOf(i) }));
  const unused = columns.filter((c) => !c.key).length;
  const shown = showUnused ? columns : columns.filter((c) => c.key);
  // Grouped like the form: who the athlete is, then each start or day.
  const groups = [
    { label: msg("columns.athlete"), keys: FIELD_KEYS.filter((k) => !/^s[12]/.test(k)) },
    ...([1, 2] as const).map((n) => ({ label: slotName(n, byDay), keys: FIELD_KEYS.filter((k) => k.startsWith(`s${n}`)) })),
  ];

  return (
    <section aria-label={t("columns.mapping")} className="rounded-xl bg-surface ring-1 ring-line">
      <div className="hidden grid-cols-[minmax(0,1.3fr)_1rem_minmax(0,1fr)_minmax(0,1fr)] gap-3 border-b border-line px-4 py-2.5 text-xs font-semibold tracking-wide text-muted uppercase sm:grid">
        <span>{t("columns.inFile")}</span>
        <span />
        <span>{t("columns.useAs")}</span>
        <span>{t("columns.firstValue")}</span>
      </div>
      <ul>
        {shown.map((c) => (
          <li
            key={c.i}
            className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-x-3 gap-y-1 border-b border-line-soft px-4 py-2.5 last:border-b-0 sm:grid-cols-[minmax(0,1.3fr)_1rem_minmax(0,1fr)_minmax(0,1fr)]"
          >
            <span className={cx("min-w-0 text-sm", c.key ? "font-medium" : "text-muted")}>
              <span className="block truncate" title={c.header}>
                {c.header}
              </span>
              <span className="block truncate text-xs font-normal text-muted sm:hidden">{firstValue(c.i) || "—"}</span>
            </span>
            <ArrowIcon className="hidden text-muted/70 sm:block" />
            <label className="min-w-0">
              <span className="sr-only">{t("columns.useColumnAs", { column: c.header })}</span>
              <select
                name={`col.${c.i}`}
                value={c.key ?? ""}
                onChange={(e) => onChange(c.i, (e.target.value || undefined) as FieldKey | undefined)}
                className={cx(
                  "block min-h-10 w-full rounded-lg border-0 bg-field px-2 text-sm ring-1 ring-line-strong",
                  !c.key && "text-muted",
                )}
              >
                <option value="">{t("columns.notUsed")}</option>
                {groups.map((g) => (
                  <optgroup key={msgId(g.label)} label={t(g.label)}>
                    {g.keys.map((k) => (
                      <option key={k} value={k}>
                        {t(fieldName(k, byDay))}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              {c.key && inferred?.includes(c.key) ? (
                <span className="mt-1 inline-block rounded-full bg-accent-soft px-2 py-px text-xs font-medium text-accent">
                  {t("columns.matched")}
                </span>
              ) : (
                c.key && required.has(c.key) && <span className="mt-0.5 block text-xs text-muted">{t("columns.required")}</span>
              )}
            </label>
            <span className="hidden truncate text-sm text-ink-2 tabular-nums sm:block" title={firstValue(c.i)}>
              {firstValue(c.i) || <span className="text-muted">—</span>}
            </span>
          </li>
        ))}
      </ul>
      {unused > 0 && (
        <p className="border-t border-line px-4 py-3 text-sm text-muted">
          {t("columns.unused", { n: unused })}{" "}
          <button type="button" className="font-semibold text-accent hover:underline" onClick={() => setShowUnused(!showUnused)}>
            {t(showUnused ? "columns.hide" : "columns.show")}
          </button>
        </p>
      )}
    </section>
  );
}

/** Row errors grouped by message ("18 rows: Start 1: AP is missing."), whatever each athlete typed. */
function errorGroups(rows: ParsedRow[]): { id: string; error: Msg; count: number }[] {
  const groups = new Map<string, { id: string; error: Msg; count: number }>();
  for (const e of rows.flatMap((r) => r.errors)) {
    const error = e.values?.raw === undefined ? e : msg(e.key, { ...e.values, raw: "…" });
    const id = msgId(error);
    groups.set(id, { id, error, count: (groups.get(id)?.count ?? 0) + 1 });
  }
  return [...groups.values()].sort((a, b) => b.count - a.count);
}

const figures = (text: ReactNode) => <strong className="tabular-nums">{text}</strong>;

/**
 * What the import gives: athletes ready (and starts, when they differ), rows
 * that need fixing and rows skipped. Then why rows fail, so a blocker isn't
 * mistaken for a warning, and warnings every athlete shares (`common`) once.
 */
export function ResultCard({ rows, common, day }: { rows: ParsedRow[]; common: Msg[]; day?: Day }) {
  const ready = rows.filter((r) => r.draft);
  const fixing = rows.filter((r) => rowStatus(r) === "error").length;
  const skipped = rows.length - ready.length - fixing;
  const starts = ready.reduce((n, r) => n + r.draft!.starts.length, 0);
  const warned = ready.filter((r) => r.warnings.some((w) => !hasMsg(common, w))).length;
  const groups = errorGroups(rows);
  const key = (dot: string, text: string) => (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden className={cx("size-2 rounded-full", dot)} />
      {text}
    </span>
  );
  return (
    <SideCard title={day ? <>{t("columns.result")} <DayBadge day={day} className="normal-case tracking-normal" /></> : t("columns.result")}>
      <p className="flex items-baseline gap-2">
        <span className="text-[32px] leading-none font-bold tracking-tight tabular-nums">{ready.length}</span>
        <span className="text-sm text-ink-2">
          {starts === ready.length ? t("columns.ready", { n: ready.length }) : t("columns.readyStarts", { n: ready.length, starts })}
        </span>
      </p>
      {(fixing > 0 || skipped > 0) && (
        <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm tabular-nums">
          {fixing > 0 && key("bg-err-fg", t("columns.toFix", { n: fixing }))}
          {skipped > 0 && key("bg-muted", t("columns.skipped", { n: skipped }))}
        </p>
      )}
      {(groups.length > 0 || common.length > 0 || warned > 0) && (
        <div className="mt-3 space-y-1 border-t border-line-soft pt-3 text-sm">
          {groups.map((g) => (
            <p key={g.id} className="text-err-fg">
              {rich("columns.rowsError", { n: g.count, error: g.error, b: figures })}
            </p>
          ))}
          {common.map((warning) => (
            <p key={msgId(warning)} className="text-warn-fg">
              {rich("columns.allAthletes", { n: ready.length, warning, b: figures })}
            </p>
          ))}
          {warned > 0 && <p className="text-warn-fg">{rich("columns.rowsWarned", { n: warned, b: figures })}</p>}
        </div>
      )}
    </SideCard>
  );
}
