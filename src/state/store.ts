import { msg, type Msg } from "~/i18n/message";
import { formatCountry, type CountryFormat } from "~/lib/countries";
import type { CompetitionType } from "~/lib/disciplines";
import type { Logo } from "~/lib/export/logos";
import { emptyCrew, type Crew } from "~/lib/export/crew";
import type { SheetColumns, SheetKind } from "~/lib/export/table";
import { DEFAULT_YARD_GUIDE, type YardGuide } from "~/lib/export/yards";
import { autoMap, hasStart2, missingRequired, numbersDays, selectStart, type FieldKey, type Mapping } from "~/lib/import/columns";
import { detectCompetitionType, detectMaxStarts } from "~/lib/import/detect";
import type { NamedSheet, SheetTable } from "~/lib/import/file";
import { inferColumns, suggestEventName } from "~/lib/import/infer";
import { remarkRows, setRemark } from "~/lib/import/remarks";
import { resultKeys, suggestResultsName, type Results } from "~/lib/import/results";
import { athleteKey, parseRows, type ParsedRow } from "~/lib/import/rows";
import { displayName } from "~/lib/names";
import {
  checkRows,
  emptyRow,
  emptyStart,
  onList,
  removeStart,
  rowsFromDays,
  rowsFromImport,
  rowsToStarts,
  type Day,
  type RegRow,
  type RowCheck,
} from "~/lib/registrations";
import {
  defaultSettings,
  DEFAULT_TIME_FORMAT,
  generateEntries,
  schedule,
  sortEntriesBy,
  unscheduledEntries,
  type ColumnKey,
  type Entry,
  type EntryInput,
  type StartListSettings,
} from "~/lib/startlist";
import { formatClock, type TimeFormat } from "~/lib/time";

export type { Day };

/**
 * All app state, in one reducer. Starts and times are derived: registrations
 * are the source of truth for athletes, `entries` hold only the order and
 * breaks, and schedule() computes every time.
 *
 * A file goes straight to a start list: it's read, its columns matched, and
 * each day's list built in one step. Columns, athletes and order can all be
 * changed afterwards, and the changes that move starts around can be undone.
 */

/** "officials" is a screen inside Print & export (judge and safety names), not a tab. */
export type Step = "start" | "data" | "list" | "final" | "officials";

/** Display settings ride along with the engine's; countryFormat is shared by both days. */
export type Settings = StartListSettings & { timeFormat: TimeFormat; countryFormat: CountryFormat };

export interface EventInfo {
  name: string;
  /** YYYY-MM-DD, or "" */
  date: string;
  location: string;
  notes: string;
}

export interface PrintOptions {
  /** The sheet shown on Print & export and used by the downloads. */
  sheet: SheetKind;
  showWarmup: boolean;
  showCheckIn: boolean;
  showStartNumber: boolean;
  /** Each BREAK starts a new page. */
  pageBreakAtBreaks: boolean;
  /** Renamed and hidden columns, per sheet. */
  columns: Partial<Record<SheetKind, SheetColumns>>;
  /** Yards → meters guide for judges (pool only). */
  yardGuide: YardGuide;
}

export interface Source {
  filename: string;
  table: SheetTable;
  /** Every sheet of an .xlsx; `sheet` is the one in use. */
  sheets?: NamedSheet[];
  sheet?: string;
}

/** The start list of the day that isn't on screen (two-day forms). */
export interface DayList {
  settings: Settings;
  entries: Entry[];
  manualOrder: boolean;
  /** YYYY-MM-DD, or "" */
  date: string;
  crew: Crew;
  results: Results | null;
}

/** What just happened, shown in a toast; `undo` offers to take it back. */
export interface Notice {
  msg: Msg;
  undo: boolean;
}

export interface AppState {
  step: Step;
  demo: boolean;
  source: Source | null;
  mapping: Mapping;
  /** Fields whose column was found by its values, not its header. */
  inferred: FieldKey[];
  /**
   * A form with one section per day: two start lists from one set of
   * athletes, Day 1 in starts[0] and Day 2 in starts[1].
   */
  twoDay: boolean;
  /** The day on screen. `settings`, `entries`, `manualOrder` and `event.date` are that day's. */
  day: Day;
  /** The other day's list, swapped in by the day tabs. Null unless `twoDay`. */
  otherDay: DayList | null;
  maxStarts: 1 | 2;
  registrations: RegRow[];
  /** importKey() of the file read that built `registrations`. */
  importedKey: string | null;
  /** Rows changed, added or deleted by hand since the file was read; a re-read keeps them as they are. */
  editedRows: string[];
  event: EventInfo;
  /** The event name was taken from the file name and hasn't been edited. */
  nameFromFile: boolean;
  settings: Settings;
  entries: Entry[];
  /** The day's judge and safety names, by OT group and zone. */
  crew: Crew;
  /**
   * The day's uploaded results, printed on the Results sheet. A finished list
   * of its own: it needs no start list and changes nothing on one.
   */
  results: Results | null;
  nextId: number;
  /** Order changed by hand since the last generate or sort. */
  manualOrder: boolean;
  print: PrintOptions;
  /** Header and sponsor logos; kept, like the event details, when a new file is loaded. */
  logos: Logo[];
  /**
   * The logos last used, which every new list starts with. Kept on this device
   * on their own (persist.ts), not in the saved state or the project file.
   * Differs from `logos` only after opening a project that has none.
   */
  savedLogos: Logo[];
  /** States before each undoable change, newest last. Not saved. */
  history: AppState[];
  /** Not saved. */
  notice: Notice | null;
}

export const initialState: AppState = {
  step: "start",
  demo: false,
  source: null,
  mapping: {},
  inferred: [],
  twoDay: false,
  day: 1,
  otherDay: null,
  maxStarts: 1,
  registrations: [],
  importedKey: null,
  editedRows: [],
  event: { name: "", date: "", location: "", notes: "" },
  nameFromFile: false,
  settings: { ...defaultSettings("POOL"), timeFormat: DEFAULT_TIME_FORMAT, countryFormat: "CODE" },
  entries: [],
  crew: emptyCrew(),
  results: null,
  nextId: 1,
  manualOrder: false,
  print: { sheet: "ATHLETES", showWarmup: true, showCheckIn: true, showStartNumber: false, pageBreakAtBreaks: false, columns: {}, yardGuide: DEFAULT_YARD_GUIDE },
  logos: [],
  savedLogos: [],
  history: [],
  notice: null,
};

export type Action =
  | { type: "load"; filename: string; table: SheetTable; sheets?: NamedSheet[]; sheet?: string }
  | { type: "sheet"; name: string }
  /** Columns changed: the file is read again and the lists follow. */
  | { type: "mapping"; mapping: Mapping }
  | { type: "day"; day: Day }
  | { type: "competition"; competition: CompetitionType }
  | { type: "updateRow"; id: string; patch: Partial<RegRow> }
  | { type: "addRow" }
  | { type: "blank" }
  | { type: "deleteRow"; id: string }
  | { type: "removeStart"; startId: string }
  /** A fixed athlete from "Not on the list" goes on the shown day's list. */
  | { type: "place"; rowId: string }
  /** Left off the shown day's list. */
  | { type: "leaveOff"; rowId: string }
  /** AP typed on the start list; the start keeps its place until a re-sort. */
  | { type: "editAp"; startId: string; ap: string }
  | { type: "maxStarts"; maxStarts: 1 | 2 }
  /** Sort the shown day's list again, with new settings when given. */
  | { type: "generate"; settings?: Settings }
  | { type: "append" }
  /** Timing settings: times change, the order doesn't. */
  | { type: "settings"; settings: Settings }
  | { type: "entries"; edit: (entries: Entry[], newId: string) => Entry[] }
  | { type: "sortColumn"; column: ColumnKey; dir: "ASC" | "DESC" }
  | { type: "event"; patch: Partial<EventInfo> }
  | { type: "print"; patch: Partial<PrintOptions> }
  /** `newId` is free for a new section row. */
  | { type: "crew"; edit: (crew: Crew, newId: string) => Crew }
  | { type: "addLogos"; logos: Omit<Logo, "id">[] }
  | { type: "updateLogo"; id: string; patch: Partial<Pick<Logo, "place" | "scale" | "sheets">> }
  | { type: "moveLogo"; id: string; by: -1 | 1 }
  | { type: "removeLogo"; id: string }
  /** A filled-in results file, for the Results sheet. */
  | { type: "results"; results: Results }
  /** Any text the organizer types as a result's remark. */
  | { type: "remark"; row: number; text: string }
  /** Back to the blank results form. */
  | { type: "clearResults" }
  | { type: "step"; step: Step }
  | { type: "demo"; filename: string; table: SheetTable; event: EventInfo }
  | { type: "restore"; state: AppState }
  | { type: "undo" }
  | { type: "dismiss" }
  | { type: "reset" };

/**
 * True when the form has one section per day: each day is its own start
 * list. Other two-start files stay two starts on one list.
 */
export function formDays(source: Source | null): boolean {
  const headers = source?.table.headers ?? [];
  return hasStart2(autoMap(headers)) && numbersDays(headers);
}

/** One day's columns of a two-day form, read as start 1; otherwise the whole mapping. */
export const dayMapping = (state: Pick<AppState, "source" | "mapping">, day: Day): Mapping =>
  formDays(state.source) ? selectStart(state.mapping, day) : state.mapping;

/** The file's rows, parsed for `day` on a two-day form. */
export function parsedRows(state: Pick<AppState, "source" | "mapping" | "settings">, day: Day = 1): ParsedRow[] {
  if (!state.source) return [];
  const mapping = dayMapping(state, day);
  return parseRows(state.source.table.rows, mapping, {
    type: state.settings.type,
    maxStarts: detectMaxStarts(mapping),
    day: formDays(state.source) ? day : undefined,
  });
}

/** What a read of the file depends on: sheet, columns and competition type. */
export function importKey(state: Pick<AppState, "source" | "mapping" | "settings">): string | null {
  if (!state.source) return null;
  const { filename, sheet } = state.source;
  return JSON.stringify([filename, sheet ?? null, state.mapping, state.settings.type]);
}

export interface MissingColumn {
  key: FieldKey;
  /** The field as the user sees it: "Discipline", or "Day 2 discipline" on a two-day form. */
  label: Msg;
}

/** Required fields with no column. While any is missing, no list can be built. */
export function missingColumns(state: Pick<AppState, "source" | "mapping">): MissingColumn[] {
  if (!state.source) return [];
  const byDay = formDays(state.source);
  return (byDay ? ([1, 2] as const) : ([1] as const))
    .flatMap((d) =>
      missingRequired(dayMapping(state, d)).map((key): MissingColumn => {
        if (key === "fullName") return { key, label: msg("missing.name") };
        // A day's own column: start 1's field read through selectStart is that day's.
        const field = key === "s1Ap" ? "Ap" : "Discipline";
        return { key: `s${d}${field}`, label: msg(field === "Ap" ? "missing.ap" : "missing.discipline", { day: byDay ? d : "none" }) };
      }),
    )
    .filter((f, i, all) => all.findIndex((g) => g.key === f.key) === i);
}

const edited = (state: AppState, id: string) =>
  state.editedRows.includes(id) ? state.editedRows : [...state.editedRows, id];

/** The starts on screen: the current day's on a two-day form, with the country as code or full name. */
export const startsOf = (state: Pick<AppState, "registrations" | "settings" | "maxStarts" | "twoDay" | "day">) =>
  rowsToStarts(state.registrations, state.settings.type, state.maxStarts, state.twoDay ? state.day : undefined).map((s) => ({
    ...s,
    country: formatCountry(s.country, state.settings.countryFormat),
  }));

export const otherOf = (day: Day): Day => (day === 1 ? 2 : 1);

/** A day's list, whether it's on screen or not. */
export function dayList(state: AppState, day: Day): DayList | null {
  if (day === state.day) {
    const { settings, entries, manualOrder, event, crew, results } = state;
    return { settings, entries, manualOrder, date: event.date, crew, results };
  }
  return state.otherDay;
}

/** An empty list for a day that isn't built yet. */
export const newDay = (settings: Settings, date: string): DayList => ({
  settings,
  entries: [],
  manualOrder: false,
  date,
  crew: emptyCrew(),
  results: null,
});

/** The day after a YYYY-MM-DD date, or "" for no date. */
export function nextDate(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  if (!date || Number.isNaN(d.getTime())) return "";
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

function switchDay(state: AppState, day: Day): AppState {
  const other = state.otherDay;
  if (!other || day === state.day) return state;
  return {
    ...state,
    day,
    settings: other.settings,
    entries: other.entries,
    manualOrder: other.manualOrder,
    crew: other.crew,
    results: other.results,
    event: { ...state.event, date: other.date },
    otherDay: dayList(state, state.day),
  };
}

/** `fn` on the shown day, then on the other day of a two-day form. */
function eachDay(state: AppState, fn: (s: AppState) => AppState): AppState {
  const shown = fn(state);
  if (!shown.otherDay) return shown;
  return switchDay(fn(switchDay(shown, otherOf(state.day))), state.day);
}

function withIds(nextId: number, list: EntryInput[]): { entries: Entry[]; nextId: number } {
  return { entries: list.map((e) => ({ ...e, id: String(nextId++) })), nextId };
}

/** New type: that type's ordering defaults, keeping the user's timing basics. */
function settingsForType(s: Settings, type: CompetitionType): Settings {
  if (s.type === type) return s;
  return { ...defaultSettings(type), startTime: s.startTime, timeFormat: s.timeFormat, countryFormat: s.countryFormat };
}

/** Both days share the competition type. */
function withType(state: AppState, type: CompetitionType): AppState {
  const other = state.otherDay;
  return {
    ...state,
    settings: settingsForType(state.settings, type),
    otherDay: other && { ...other, settings: settingsForType(other.settings, type) },
  };
}

/** Sheet options are kept, but after showing results a new list opens on its athlete sheet again. */
const printForNewList = (state: AppState): PrintOptions =>
  state.results ? { ...state.print, sheet: "ATHLETES" } : state.print;

/** Only results, without a start list (uploaded from the home page after the event). */
export const resultsOnly = (state: AppState) => !!state.results && !state.source && !state.registrations.length;

/** How many of the results are starts on `day`. */
function resultMatches(state: AppState, results: Results, day: Day): number {
  const starts = new Set(startsOf({ ...state, day }).map((s) => `${athleteKey(s)}|${s.discipline}`));
  return resultKeys(results).filter((k) => starts.has(k)).length;
}

/** True when a start list is loaded and none of the results are on it: probably another competition's. */
export const resultsUnrelated = (state: AppState, results: Results) =>
  state.registrations.length > 0 && resultMatches(state, results, state.day) === 0;

/**
 * Results go beside the start list, which stays as it is. A demo's made-up
 * list makes way for them. On a two-day form they go to the day they match.
 */
function loadResults(state: AppState, results: Results): AppState {
  let base = state;
  if (state.demo) {
    const { timeFormat, countryFormat } = state.settings;
    base = {
      ...initialState,
      print: state.print,
      savedLogos: state.savedLogos,
      settings: { ...initialState.settings, timeFormat, countryFormat },
    };
  }
  if (!base.source && !base.registrations.length) {
    const suggested = !base.event.name || base.nameFromFile ? suggestResultsName(results.filename) : "";
    base = {
      ...withType(base, results.type),
      logos: base.savedLogos,
      event: suggested ? { ...base.event, name: suggested } : base.event,
      nameFromFile: !!suggested || base.nameFromFile,
    };
  } else if (base.otherDay) {
    const other = otherOf(base.day);
    if (resultMatches(base, results, other) > resultMatches(base, results, base.day)) base = switchDay(base, other);
  }
  return {
    ...base,
    results,
    print: { ...base.print, sheet: "RESULTS" },
    step: "final",
    notice: { msg: msg("notice.results", { n: results.rows.length, day: dayValue(base) }), undo: false },
  };
}

function loadSource(state: AppState, source: Source): AppState {
  const found = inferColumns(source.table.headers, source.table.rows, autoMap(source.table.headers));
  const type = detectCompetitionType(source.table.rows, found.mapping);
  const { startTime, timeFormat, countryFormat } = state.settings;
  const settings = { ...defaultSettings(type), startTime, timeFormat, countryFormat };
  const twoDay = formDays(source);
  // The name from the file, unless the user named the event (kept across uploads).
  const suggested = !state.event.name || state.nameFromFile ? suggestEventName(source.filename) : "";
  return {
    ...initialState,
    print: printForNewList(state),
    event: suggested ? { ...state.event, name: suggested } : state.event,
    nameFromFile: !!suggested || (state.nameFromFile && !state.event.name),
    logos: state.savedLogos,
    savedLogos: state.savedLogos,
    settings,
    twoDay,
    otherDay: twoDay ? newDay(settings, nextDate(state.event.date)) : null,
    step: "list",
    source,
    mapping: found.mapping,
    inferred: found.inferred,
  };
}

/**
 * Reads the file into athletes. Rows edited by hand keep their edits, rows
 * deleted by hand stay deleted, and athletes added by hand stay.
 */
function readFile(state: AppState): AppState {
  const table = state.source?.table.rows ?? [];
  const maxStarts = state.twoDay ? 1 : detectMaxStarts(state.mapping);
  const read = state.twoDay
    ? rowsFromDays([parsedRows(state, 1), parsedRows(state, 2)], table, [dayMapping(state, 1), dayMapping(state, 2)])
    : rowsFromImport(parsedRows(state), table, state.mapping, maxStarts);
  const byHand = new Set(state.editedRows);
  const before = new Map(state.registrations.map((r) => [r.id, r]));
  const registrations = [
    ...read.filter((r) => !byHand.has(r.id) || before.has(r.id)).map((r) => (byHand.has(r.id) ? before.get(r.id)! : r)),
    ...state.registrations.filter((r) => byHand.has(r.id) && r.rowNumber === null),
  ];
  return { ...state, maxStarts, registrations, importedKey: importKey(state) };
}

/** The shown day's list sorted from scratch. */
function generateDay(state: AppState): AppState {
  const ids = withIds(state.nextId, generateEntries(startsOf(state), state.settings));
  return { ...state, ...ids, manualOrder: false };
}

/** Starts not on the shown day's list yet go at the end. */
function appendDay(state: AppState): AppState {
  const scheduled = state.entries.map((e) => (e.kind === "START" ? e.startId : null));
  const added = withIds(state.nextId, unscheduledEntries(scheduled, startsOf(state), state.settings));
  if (!added.entries.length) return state;
  return { ...state, entries: [...state.entries, ...added.entries], nextId: added.nextId };
}

/** Sorted again, unless the order was changed by hand: then new starts go at the end. */
const placeDay = (state: AppState) => (state.manualOrder && state.entries.length ? appendDay(state) : generateDay(state));

/** Reads the file and builds every day's list, once every required column is known. */
function build(state: AppState): AppState {
  if (!state.source || missingColumns(state).length) return state;
  return eachDay(readFile(state), placeDay);
}

export interface WaitingRow {
  row: RegRow;
  check: RowCheck;
  /** Nothing to fix: its starts can go on the list. */
  ready: boolean;
}

/**
 * Athletes on the shown day who aren't on its list: their data has an error,
 * or they were fixed or added after the list was built. Not while there's no
 * list yet.
 */
export function notOnList(state: AppState): WaitingRow[] {
  if (!state.entries.length) return [];
  const day = state.twoDay ? state.day : undefined;
  const checks = checkRows(state.registrations, state.settings.type, state.maxStarts, day);
  const listed = new Set(state.entries.flatMap((e) => (e.kind === "START" ? [e.startId] : [])));
  return state.registrations.flatMap((row) => {
    const check = checks.get(row.id)!;
    if (!onList(row, day) || check.notEntered) return [];
    const ready = !Object.keys(check.errors).length;
    const waiting = check.starts.some((s) => !listed.has(s.id));
    return !ready || waiting ? [{ row, check, ready }] : [];
  });
}

/** Position and OT of a start on the shown day's list, as the list shows it. */
function slotOf(state: AppState, startId: string): { n: number; ot: number } | null {
  const byId = new Map(startsOf(state).map((s) => [s.id, s]));
  const live = state.entries.filter((e) => e.kind === "BREAK" || byId.has(e.startId));
  const rows = schedule(live, byId, state.settings).filter((r) => r.kind === "START");
  const i = rows.findIndex((r) => r.start.id === startId);
  return i < 0 ? null : { n: i + 1, ot: rows[i].ot };
}

const rowName = (row: RegRow | undefined) => (row && displayName(row)) || msg("notice.theAthlete");
/** For messages that name the day on a two-day form, and only then. */
export const dayValue = (state: Pick<AppState, "twoDay" | "day">) => (state.twoDay ? state.day : "none");

/** A fixed athlete's starts go where they belong on the shown day, or at the end of a list ordered by hand. */
function place(state: AppState, rowId: string): AppState {
  const ids = startsOf(state).filter((s) => s.athleteId === rowId).map((s) => s.id);
  if (!ids.length) return state;
  const next = placeDay(state);
  const slot = slotOf(next, ids[0]);
  const name = rowName(state.registrations.find((r) => r.id === rowId));
  const placed = slot
    ? msg("notice.placedAt", { name, position: slot.n, ot: formatClock(slot.ot, state.settings.timeFormat) })
    : msg("notice.placed", { name });
  return { ...next, notice: { msg: placed, undo: true } };
}

function leaveOff(state: AppState, rowId: string): AppState {
  const row = state.registrations.find((r) => r.id === rowId);
  if (!row) return state;
  const patch: Partial<RegRow> = state.twoDay
    ? { dayOff: state.day === 1 ? [true, !!row.dayOff?.[1]] : [!!row.dayOff?.[0], true] }
    : { excluded: true };
  return {
    ...state,
    registrations: state.registrations.map((r) => (r.id === rowId ? { ...r, ...patch } : r)),
    editedRows: edited(state, rowId),
    notice: { msg: msg("notice.leftOff", { name: rowName(row), day: dayValue(state) }), undo: true },
  };
}

function editAp(state: AppState, startId: string, ap: string): AppState {
  const [, id, n] = /^(.+)-s([12])$/.exec(startId) ?? [];
  const row = state.registrations.find((r) => r.id === id);
  if (!row) return state;
  const starts: RegRow["starts"] = [...row.starts];
  starts[Number(n) - 1] = { ...starts[Number(n) - 1], ap };
  const unit = /:/.test(ap) ? "" : " m";
  return {
    ...state,
    registrations: state.registrations.map((r) => (r.id === id ? { ...r, starts } : r)),
    editedRows: edited(state, row.id),
    // The order no longer follows the sort: Re-sort list shows it.
    manualOrder: true,
    notice: { msg: msg("notice.ap", { name: rowName(row), ap: `${ap}${unit}` }), undo: true },
  };
}

/**
 * A save from when a two-day form was built one day at a time (`use`): the
 * saved day keeps its athlete edits, order and breaks, and the other day is
 * read from the file and generated.
 */
export function upgradeOneDaySave(state: AppState, use: Day): AppState {
  const fresh = readFile({ ...state, twoDay: true, importedKey: null, otherDay: null, registrations: [], editedRows: [] });
  const saved = new Map(state.registrations.map((r) => [r.id, r]));
  const moved = (r: RegRow, base: RegRow["starts"]): RegRow => {
    const starts: RegRow["starts"] = [...base];
    starts[use - 1] = r.starts[0];
    const dayOff: [boolean, boolean] = [false, false];
    dayOff[use - 1] = r.excluded;
    return { ...r, starts, excluded: false, dayOff };
  };
  const fromFile = new Set(fresh.registrations.map((r) => r.id));
  const registrations = [
    ...fresh.registrations.map((r) => (saved.has(r.id) ? moved(saved.get(r.id)!, r.starts) : r)),
    ...state.registrations.filter((r) => !fromFile.has(r.id)).map((r) => moved(r, [emptyStart(), emptyStart()])),
  ];
  const entries = state.entries.map((e) => (e.kind === "START" ? { ...e, startId: e.startId.replace(/-s1$/, `-s${use}`) } : e));
  const upgraded: AppState = {
    ...state,
    twoDay: true,
    day: use,
    maxStarts: 1,
    registrations,
    entries,
    importedKey: fresh.importedKey,
    otherDay: newDay(state.settings, use === 1 ? nextDate(state.event.date) : ""),
  };
  const other = otherOf(use);
  const more = withIds(upgraded.nextId, generateEntries(startsOf({ ...upgraded, day: other }), state.settings));
  return { ...upgraded, nextId: more.nextId, otherDay: { ...upgraded.otherDay!, entries: more.entries } };
}

function apply(state: AppState, action: Action): AppState {
  switch (action.type) {
    case "load": {
      const loaded = loadSource(state, {
        filename: action.filename,
        table: action.table,
        sheets: action.sheets,
        sheet: action.sheet,
      });
      const built = build(loaded);
      const rows = action.table.rows.length;
      const read = !rows
        ? msg("notice.fileEmpty")
        : missingColumns(built).length
          ? msg("notice.fileQuestion", { rows })
          : msg(built.twoDay ? "notice.fileBuiltDays" : "notice.fileBuilt", { rows, athletes: built.registrations.length });
      return { ...built, notice: { msg: read, undo: false } };
    }
    case "sheet": {
      const sheet = state.source?.sheets?.find((s) => s.name === action.name);
      if (!state.source || !sheet) return state;
      return build(loadSource(state, { ...state.source, table: sheet.table, sheet: sheet.name }));
    }
    case "mapping": {
      // A column picked by hand isn't "matched by its values" any more.
      const inferred = state.inferred.filter((k) => action.mapping[k] === state.mapping[k]);
      let next: AppState = { ...state, mapping: action.mapping, inferred };
      const discipline = (m: Mapping) => [m.s1Discipline, m.s2Discipline].join();
      if (state.source && discipline(action.mapping) !== discipline(state.mapping)) {
        next = withType(next, detectCompetitionType(state.source.table.rows, action.mapping));
      }
      const wasMissing = missingColumns(state).length > 0;
      const built = build(next);
      if (wasMissing && built !== next) {
        return { ...built, notice: { msg: msg("notice.listBuilt", { n: eachDayStarts(built) }), undo: false } };
      }
      return built;
    }
    case "day":
      return switchDay(state, action.day);
    case "competition": {
      // New ordering defaults: both days are sorted again.
      const typed = withType(state, action.competition);
      const fresh = eachDay(typed, (s) => ({ ...s, manualOrder: false }));
      const built = build(fresh);
      return { ...built, notice: { msg: msg("notice.type", { type: action.competition }), undo: true } };
    }
    case "updateRow":
      return {
        ...state,
        registrations: state.registrations.map((r) => (r.id === action.id ? { ...r, ...action.patch } : r)),
        editedRows: edited(state, action.id),
      };
    case "addRow":
      return {
        ...state,
        registrations: [...state.registrations, emptyRow(`n${state.nextId}`)],
        editedRows: edited(state, `n${state.nextId}`),
        nextId: state.nextId + 1,
      };
    case "blank":
      // No file: type athletes in by hand.
      return {
        ...initialState,
        settings: state.settings,
        event: state.event,
        print: printForNewList(state),
        logos: state.savedLogos,
        savedLogos: state.savedLogos,
        step: "data",
        maxStarts: 1,
        registrations: [emptyRow("n1")],
        nextId: 2,
      };
    case "deleteRow": {
      const row = state.registrations.find((r) => r.id === action.id);
      return {
        ...state,
        registrations: state.registrations.filter((r) => r.id !== action.id),
        editedRows: edited(state, action.id),
        notice: { msg: msg("notice.deleted", { name: rowName(row) }), undo: true },
      };
    }
    case "removeStart": {
      // Only the registration changes: its entry is skipped while the start is
      // off the list, and comes back in the same place when it's put back.
      const [, id, n] = /^(.+)-s([12])$/.exec(action.startId) ?? [];
      if (!id) return state;
      const day = state.twoDay ? state.day : undefined;
      const row = state.registrations.find((r) => r.id === id);
      return {
        ...state,
        registrations: state.registrations.map((r) =>
          r.id === id ? removeStart(r, Number(n) as 1 | 2, state.settings.type, state.maxStarts, day) : r,
        ),
        editedRows: edited(state, id),
        notice: { msg: msg("notice.startOff", { name: rowName(row), day: dayValue(state) }), undo: true },
      };
    }
    case "place":
      return place(state, action.rowId);
    case "leaveOff":
      return leaveOff(state, action.rowId);
    case "editAp":
      return editAp(state, action.startId, action.ap);
    case "maxStarts":
      return { ...state, maxStarts: action.maxStarts };
    case "generate": {
      const next = generateDay(action.settings ? { ...state, settings: action.settings } : state);
      return { ...next, notice: { msg: msg("notice.sorted"), undo: state.entries.length > 0 } };
    }
    case "append": {
      const next = appendDay(state);
      return { ...next, notice: { msg: msg("notice.appended", { n: next.entries.length - state.entries.length }), undo: true } };
    }
    case "settings": {
      const { countryFormat } = action.settings;
      const other = state.otherDay;
      return {
        ...state,
        settings: action.settings,
        otherDay: other && { ...other, settings: { ...other.settings, countryFormat } },
      };
    }
    case "entries":
      return {
        ...state,
        entries: action.edit(state.entries, String(state.nextId)),
        nextId: state.nextId + 1,
        manualOrder: true,
      };
    case "sortColumn": {
      const byId = new Map(startsOf(state).map((s) => [s.id, s]));
      return {
        ...state,
        entries: sortEntriesBy(state.entries, byId, action.column, action.dir, state.settings),
        manualOrder: false,
        notice: { msg: msg("notice.sortedColumn"), undo: true },
      };
    }
    case "event": {
      const event = { ...state.event, ...action.patch };
      const nameFromFile = action.patch.name === undefined && state.nameFromFile;
      // Day 2 is the day after Day 1 until it's given a date of its own.
      const other = state.otherDay;
      const follows = other && state.day === 1 && action.patch.date !== undefined;
      if (!follows || (other.date && other.date !== nextDate(state.event.date))) return { ...state, event, nameFromFile };
      return { ...state, event, nameFromFile, otherDay: { ...other, date: nextDate(event.date) } };
    }
    case "print":
      return { ...state, print: { ...state.print, ...action.patch } };
    case "crew":
      return { ...state, crew: action.edit(state.crew, `c${state.nextId}`), nextId: state.nextId + 1 };
    case "addLogos": {
      // Remembered logos bring ids from an earlier list, whose numbering this one doesn't know.
      const taken = new Set(state.logos.map((l) => l.id));
      let nextId = state.nextId;
      const added = action.logos.map((l) => {
        while (taken.has(`l${nextId}`)) nextId++;
        return { ...l, id: `l${nextId++}` };
      });
      return { ...state, logos: [...state.logos, ...added], nextId };
    }
    case "updateLogo": {
      const updated = state.logos.map((l) => (l.id === action.id ? { ...l, ...action.patch } : l));
      // A logo moved to another place goes to the end of that place.
      const moved = updated.find((l) => l.id === action.id);
      const before = state.logos.find((l) => l.id === action.id);
      if (!moved || moved.place === before?.place) return { ...state, logos: updated };
      return { ...state, logos: [...updated.filter((l) => l.id !== action.id), moved] };
    }
    case "moveLogo":
      return { ...state, logos: moveWithinPlace(state.logos, action.id, action.by) };
    case "removeLogo":
      return { ...state, logos: state.logos.filter((l) => l.id !== action.id) };
    case "results":
      return loadResults(state, action.results);
    case "remark": {
      const results = state.results && setRemark(state.results, action.row, action.text);
      if (!results || results === state.results) return state;
      return { ...state, results, notice: { msg: msg("notice.remark", { name: remarkRows(results)[action.row].name }), undo: true } };
    }
    case "clearResults":
      return { ...state, results: null, notice: { msg: msg("notice.resultsCleared"), undo: true } };
    case "step":
      return { ...state, step: action.step };
    case "demo": {
      const { settings, savedLogos } = state;
      const loaded = loadSource({ ...initialState, settings, savedLogos, event: action.event }, { filename: action.filename, table: action.table });
      return { ...build({ ...loaded, nameFromFile: false }), demo: true };
    }
    case "restore": {
      // A project without logos opens as it was saved, but doesn't make the device forget them.
      const savedLogos = action.state.logos.length ? action.state.logos : state.savedLogos;
      return { ...action.state, savedLogos, history: [], notice: null };
    }
    case "dismiss":
      return state.notice ? { ...state, notice: null } : state;
    case "undo":
    case "reset":
      return state;
  }
}

const eachDayStarts = (state: AppState) =>
  ([1, 2] as const).slice(0, state.twoDay ? 2 : 1).reduce((n, d) => n + startsOf({ ...state, day: d }).length, 0);

/** Changes that move starts around (or rebuild the lists), or to uploaded results: they can be undone. */
const UNDOABLE = new Set<Action["type"]>([
  "mapping",
  "competition",
  "deleteRow",
  "removeStart",
  "place",
  "leaveOff",
  "editAp",
  "generate",
  "append",
  "sortColumn",
  "remark",
  "clearResults",
]);
/** The logos as they are after these are the ones to remember for the next list. */
const LOGO_ACTIONS = new Set<Action["type"]>(["addLogos", "updateLogo", "moveLogo", "removeLogo"]);
/** These leave the undo history alone; any other change ends it, so Undo can't skip over newer work. */
const NEUTRAL = new Set<Action["type"]>(["step", "print", "dismiss", "event", ...LOGO_ACTIONS]);
const MAX_HISTORY = 20;

export function reducer(state: AppState, action: Action): AppState {
  if (action.type === "reset") {
    const { timeFormat, countryFormat } = state.settings;
    return { ...initialState, settings: { ...initialState.settings, timeFormat, countryFormat } };
  }
  if (action.type === "undo") {
    const prev = state.history.at(-1);
    if (!prev) return state;
    const history = state.history.slice(0, -1);
    // The screen, event details, sheet options and logos stay as they are; the rest is as it was.
    const { step, event, nameFromFile, print, logos, savedLogos } = state;
    return { ...prev, step, event, nameFromFile, print, logos, savedLogos, history, notice: { msg: msg("notice.undone"), undo: history.length > 0 } };
  }
  const applied = apply(state, action);
  if (applied === state) return state;
  const next = LOGO_ACTIONS.has(action.type) ? { ...applied, savedLogos: applied.logos } : applied;
  if (UNDOABLE.has(action.type)) {
    const snapshot = { ...state, history: [], notice: null };
    const notice = next.notice !== state.notice ? next.notice : { msg: msg("notice.done"), undo: true };
    return { ...next, history: [...state.history, snapshot].slice(-MAX_HISTORY), notice };
  }
  if (NEUTRAL.has(action.type)) return next;
  // Loading a file keeps its "read N rows" notice; anything else clears an old one.
  return { ...next, history: [], notice: next.notice !== state.notice ? next.notice : null };
}

/** Swaps a logo with its neighbour in the same place (left to right). */
function moveWithinPlace(logos: Logo[], id: string, by: -1 | 1): Logo[] {
  const i = logos.findIndex((l) => l.id === id);
  if (i < 0) return logos;
  let j = i + by;
  while (j >= 0 && j < logos.length && logos[j].place !== logos[i].place) j += by;
  if (j < 0 || j >= logos.length) return logos;
  const out = [...logos];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

/** Which tabs can be opened. */
export function reachable(state: AppState, step: Step): boolean {
  switch (step) {
    case "start":
      return true;
    case "data":
    case "list":
      return !!state.source || state.registrations.length > 0;
    case "final":
      return !!state.results || !!state.otherDay?.results || reachable(state, "officials");
    case "officials":
      return state.entries.length > 0 || !!state.otherDay?.entries.length;
  }
}
