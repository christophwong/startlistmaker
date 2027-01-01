import * as z from "zod/mini";
import { msg, type MessageKey, type Msg } from "~/i18n/message";
import { DEPTH_DISCIPLINES, POOL_DISCIPLINES } from "./disciplines";
import { parseClock } from "./time";

/** `{ field: first problem }` for rendering next to inputs. */
export type FieldErrors = Record<string, Msg | undefined>;

export function fieldErrors(error: z.core.$ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".");
    // Only a fixed choice (a select, a radio button) fails without a message of its own.
    out[key] ??= (issue.code === "custom" && (issue.params?.msg as Msg | undefined)) || msg("settings.error.other");
  }
  return out;
}

/** zod wants text, so the message travels in `params`. */
const fail = (ctx: z.core.ParsePayload, input: string, problem: Msg) => {
  ctx.issues.push({ code: "custom", message: problem.key, params: { msg: problem }, input });
  return z.NEVER;
};

const clockValue = (v: string, ctx: z.core.ParsePayload, problem: MessageKey) => parseClock(v) ?? fail(ctx, v, msg(problem));
const clock = (problem: MessageKey) => z.pipe(z.string(), z.transform((v: string, ctx) => clockValue(v, ctx, problem)));
const optionalClock = z.pipe(
  z.string(),
  z.transform((v: string, ctx) => (v.trim() ? clockValue(v, ctx, "settings.error.time") : null)),
);
/** A whole number from a form field, with messages that name the field. */
const int = (min: number, max: number, name: MessageKey) =>
  z.pipe(
    z.string(),
    z.transform((v: string, ctx) => {
      const n = Number(v);
      const field = msg(name);
      if (v.trim() === "" || Number.isNaN(n)) return fail(ctx, v, msg("settings.error.number", { field }));
      if (!Number.isInteger(n)) return fail(ctx, v, msg("settings.error.whole", { field }));
      if (n < min) return fail(ctx, v, msg("settings.error.min", { field, min }));
      if (n > max) return fail(ctx, v, msg("settings.error.max", { field, max }));
      return n;
    }),
  );

const disciplineList = z.pipe(
  z.string(),
  z.pipe(
    z.transform((v: string) => v.split(",").filter(Boolean)),
    z.array(z.enum([...POOL_DISCIPLINES, ...DEPTH_DISCIPLINES])).check(z.maxLength(8)),
  ),
);

export const settingsSchema = z.object({
  startTime: clock("settings.error.startTime"),
  spacingMode: z.enum(["FIXED", "DIVE_TIME"]),
  intervalMin: int(1, 120, "settings.errorField.interval"),
  staIntervalMin: int(1, 120, "settings.errorField.staInterval"),
  bufferMin: int(0, 60, "settings.errorField.buffer"),
  roundToMin: int(1, 30, "settings.errorField.rounding"),
  lanes: int(1, 10, "settings.errorField.lanes"),
  staLanes: int(1, 10, "settings.errorField.staLanes"),
  firstLane: int(1, 10, "settings.errorField.firstLane"),
  staFirstLane: int(1, 10, "settings.errorField.staFirstLane"),
  scheduleMode: z.enum(["ROUNDS", "SINGLE"]),
  round2Order: z.enum(["SORTED", "ROUND1_ORDER"]),
  minRecoveryMin: int(0, 600, "settings.errorField.recovery"),
  roundBreakMin: int(0, 600, "settings.errorField.roundBreak"),
  halftimeBreakMin: int(0, 600, "settings.errorField.halftime"),
  groupBy: z.enum(["DISCIPLINE", "MIXED"]),
  blockOrder: disciplineList,
  genderOrder: z.enum(["NONE", "F_FIRST", "M_FIRST"]),
  sortBy: z.enum(["AP", "PB", "DIVE_TIME", "NAME", "REGISTRATION"]),
  sortDir: z.enum(["ASC", "DESC", "VALLEY", "HILL", "ALTERNATE"]),
  timeFormat: z.enum(["24h", "12h"]),
  countryFormat: z.enum(["CODE", "NAME"]),
});

export const breakSchema = z.object({
  breakMin: z.pipe(
    z.string(),
    z.transform((v: string, ctx) => {
      if (v.trim() === "") return null;
      const n = Number(v);
      return Number.isInteger(n) && n >= 0 && n <= 600 ? n : fail(ctx, v, msg("settings.error.breakMinutes"));
    }),
  ),
  resumeAt: optionalClock,
});
