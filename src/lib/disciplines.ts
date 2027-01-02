import { formatDuration, parseDuration } from "./time";

export type CompetitionType = "POOL" | "DEPTH";

export const POOL_DISCIPLINES = ["STA", "DYN", "DYNB", "DNF"] as const;
export const DEPTH_DISCIPLINES = ["CWT", "CWTB", "CNF", "FIM"] as const;

export type PoolDiscipline = (typeof POOL_DISCIPLINES)[number];
export type DepthDiscipline = (typeof DEPTH_DISCIPLINES)[number];
export type Discipline = PoolDiscipline | DepthDiscipline;

/** Default block order for pool dynamic disciplines (ECAC sheets). */
export const POOL_DYNAMIC_ORDER: PoolDiscipline[] = ["DNF", "DYNB", "DYN"];

export function disciplinesFor(type: CompetitionType): readonly Discipline[] {
  return type === "POOL" ? POOL_DISCIPLINES : DEPTH_DISCIPLINES;
}

export function isDiscipline(value: string, type?: CompetitionType): value is Discipline {
  const list: readonly string[] = type
    ? disciplinesFor(type)
    : [...POOL_DISCIPLINES, ...DEPTH_DISCIPLINES];
  return list.includes(value);
}

/** STA performances are durations; everything else is meters. */
export function isTimedDiscipline(d: string): boolean {
  return d === "STA";
}

/**
 * Maps free text such as "Static (STA)", "dynamic bi-fins", "Bifins (DYNB)"
 * or "No fins" to a discipline code. "No fins" is ambiguous between pool
 * and depth, so the competition type decides.
 */
export function normalizeDiscipline(
  raw: string | null | undefined,
  type: CompetitionType,
): Discipline | null {
  if (!raw) return null;
  const s = raw.toUpperCase();

  // Bi-fins first: "DYNB", "DYN-B" (AIDA Deutschland), "DYN-BI", "DYN Bi-Fins".
  const bi = s.match(/\b(DYN|CWT)[- ]?B(?:I(?:[- ]?FINS?)?)?\b/);
  if (bi) return `${bi[1] as "DYN" | "CWT"}B`;
  const code = s.match(/\b(DNF|DYN|STA|CWT|CNF|FIM)\b/);
  if (code) return code[1] as Discipline;

  // German names as AIDA Deutschland writes them: "Dynamik mit Stereoflosse", "Tieftauchen ohne Flossen".
  const t = s.toLowerCase().replace(/[^a-z]+/g, " ");
  const bifins = /\bbi ?fins?\b|\bbifin|\bstereoflossen?\b/.test(t);
  const nofins = /\bno ?fins?\b|\bnofins?\b|\bwithout fins\b|\bohne flossen\b/.test(t);

  // Variable weight isn't a competition discipline.
  if (/\bvariab/.test(t)) return null;
  if (/\bstati(c|k)\b|\bstatisch/.test(t)) return "STA";
  if (/\bfree ?immersion\b|\bherabziehen\b/.test(t)) return "FIM";
  if (/\bdynami(c|k)\b|\bdynamisch|\bstreckentauchen\b/.test(t)) return nofins ? "DNF" : bifins ? "DYNB" : "DYN";
  if (/\bconstant\b|\bkonstant|\btieftauchen\b/.test(t)) return nofins ? "CNF" : bifins ? "CWTB" : "CWT";
  if (nofins) return type === "POOL" ? "DNF" : "CNF";
  if (bifins) return type === "POOL" ? "DYNB" : "CWTB";
  if (/\bmono ?fin\b|\bwith fins\b|\bmonoflosse\b|\bmit flossen?\b/.test(t)) return type === "POOL" ? "DYN" : "CWT";
  return null;
}

const NO_START =
  /^(none|no|n\/?a|-+|no second start|just one|only one|0|nein|keine?[rn]?|keine?n? (zweite[rn]?|2\.) start)$|^(n\/?a|none)\b|^(just|only) (doing )?one start\b|^nur (ein|einen|1) start\b/i;

/** "N/A - Only doing one start", "none", "-": the athlete has no such start. */
export const isNoStart = (raw: string) => NO_START.test(raw.trim());

/**
 * A checkbox question exports every ticked box in one cell ("DNF, DYN").
 * True when that names more than one discipline, so none can be picked.
 */
export function namesSeveralDisciplines(raw: string, type: CompetitionType): boolean {
  const found = raw.split(/[,;]/).map((part) => normalizeDiscipline(part.trim(), type));
  return new Set(found.filter(Boolean)).size > 1;
}

/**
 * Parses an AP/PB value for a discipline: seconds for STA ("4:30"),
 * whole meters otherwise ("75", "75m", "75 meters").
 */
export function parsePerformance(
  discipline: string,
  raw: string | number | null | undefined,
): number | null {
  if (raw === null || raw === undefined || String(raw).trim() === "") return null;
  if (isTimedDiscipline(discipline)) return parseDuration(raw);
  const m = String(raw)
    .trim()
    .toLowerCase()
    .replace(",", ".")
    .match(/^(\d+(?:\.\d+)?)\s*(?:m|mt|mts|meters?|metres?)?\.?$/);
  if (!m) return null;
  return Math.round(Number(m[1]));
}

export function formatPerformance(
  discipline: string,
  value: number | null | undefined,
  { unit = true }: { unit?: boolean } = {},
): string {
  if (value === null || value === undefined) return "";
  if (isTimedDiscipline(discipline)) return formatDuration(value);
  return unit ? `${value} m` : String(value);
}
