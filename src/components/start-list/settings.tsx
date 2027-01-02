import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowIcon, SortIcon } from "~/components/icons";
import { Button, Field, RadioGroup, Segmented, SelectField, SideCard } from "~/components/ui";
import { t } from "~/i18n";
import type { CountryFormat } from "~/lib/countries";
import { disciplinesFor, type Discipline } from "~/lib/disciplines";
import type { StartListSettings } from "~/lib/startlist";
import { toTimeInput, type TimeFormat } from "~/lib/time";
import { fieldErrors, settingsSchema, type FieldErrors } from "~/lib/validation";

export type SettingsValues = StartListSettings & { timeFormat: TimeFormat; countryFormat: CountryFormat };

/**
 * Settings that decide the order (generateEntries reads them). The rest only
 * set times (schedule() reads them), so they apply as they're typed.
 */
export const ORDER_KEYS = [
  "groupBy",
  "blockOrder",
  "genderOrder",
  "sortBy",
  "sortDir",
  "scheduleMode",
  "round2Order",
  "minRecoveryMin",
  "roundBreakMin",
  "halftimeBreakMin",
] as const satisfies readonly (keyof SettingsValues)[];

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

interface Props {
  values: SettingsValues;
  maxStarts: number;
  /** Timing changed: times move, the order stays. */
  onTiming(settings: SettingsValues): void;
  /** Re-sort list with these settings (the order ones included). */
  onResort(settings: SettingsValues): void;
  /** Highlight Re-sort list: the order was changed by hand. */
  manualOrder: boolean;
}

/** The current type's disciplines in block order, with ↑↓ to rearrange. */
function BlockOrder({
  order,
  type,
  onChange,
}: {
  order: Discipline[];
  type: SettingsValues["type"];
  onChange(order: Discipline[]): void;
}) {
  const mine = disciplinesFor(type);
  const visible = [...order.filter((d) => mine.includes(d)), ...mine.filter((d) => !order.includes(d))];
  const move = (i: number, j: number) => {
    const next = [...visible];
    [next[i], next[j]] = [next[j], next[i]];
    // Keep the other competition type's order as it was.
    onChange([...next, ...order.filter((d) => !mine.includes(d))]);
  };
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-medium">{t("settings.disciplineOrder")}</legend>
      <ol className="divide-y divide-line rounded-lg ring-1 ring-line-strong">
        {visible.map((d, i) => (
          <li key={d} className="flex items-center gap-2 px-3 py-1.5 text-sm">
            <span className="w-5 text-muted tabular-nums">{i + 1}.</span>
            <span className="flex-1">
              <strong>{d}</strong> <span className="text-muted">{t(`discipline.${d}`)}</span>
            </span>
            <Button type="button" variant="ghost" size="sm" aria-label={t("settings.moveEarlier", { discipline: d })} disabled={i === 0} onClick={() => move(i, i - 1)}>
              <ArrowIcon dir="up" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={t("settings.moveLater", { discipline: d })}
              disabled={i === visible.length - 1}
              onClick={() => move(i, i + 1)}
            >
              <ArrowIcon dir="down" />
            </Button>
          </li>
        ))}
      </ol>
    </fieldset>
  );
}

// Fields in "More settings" whose error should open it.
const MORE_FIELDS = ["staIntervalMin", "staLanes", "firstLane", "staFirstLane", "roundToMin", "minRecoveryMin", "roundBreakMin"];

/**
 * Two fields side by side that share rows for label, input and hint, so the
 * inputs line up when only one label wraps, as they do in German.
 */
const PAIR = "grid grid-cols-2 gap-x-3 [&>div]:row-span-3 [&>div]:grid [&>div]:grid-rows-subgrid [&_label]:self-end";

/**
 * The Schedule card: the settings people change most (first OT, zones,
 * spacing, order, half-time break), then "More settings" for the rest.
 * Timing applies as it's typed; order settings wait for Re-sort list, which
 * can be undone. Remount it (key) when the order settings change elsewhere.
 */
export function ScheduleCard({
  values,
  maxStarts,
  onTiming,
  onResort,
  manualOrder,
  moreOpen,
  onMoreToggle,
}: Props & { moreOpen: boolean; onMoreToggle(open: boolean): void }) {
  const pool = values.type === "POOL";
  const [spacing, setSpacing] = useState(values.spacingMode);
  const [groupBy, setGroupBy] = useState(values.groupBy);
  const [blockOrder, setBlockOrder] = useState(values.blockOrder);
  const [errors, setErrors] = useState<FieldErrors>({});
  // Order settings changed here but not applied yet.
  const [pending, setPending] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  const read = (): SettingsValues | null => {
    const result = settingsSchema.safeParse(Object.fromEntries(new FormData(form.current!)));
    setErrors(result.success ? {} : fieldErrors(result.error));
    return result.success ? { ...result.data, type: values.type } : null;
  };
  const changed = () => {
    const next = read();
    if (!next) return;
    const timing = { ...next, ...Object.fromEntries(ORDER_KEYS.map((k) => [k, values[k]])) } as SettingsValues;
    if (!same(timing, values)) onTiming(timing);
    setPending(ORDER_KEYS.some((k) => !same(next[k], values[k])));
  };
  // The discipline order is moved with buttons, not inputs: check it when it changes.
  const firstOrder = useRef(blockOrder);
  useEffect(() => {
    if (blockOrder !== firstOrder.current) changed();
  }, [blockOrder]);
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const next = read();
    if (!next) return;
    setPending(false);
    onResort(next);
  };
  const hidden = (name: keyof SettingsValues) => <input type="hidden" name={name} value={String(values[name])} />;
  const moreError = MORE_FIELDS.some((f) => errors[f]);
  const error = (name: keyof SettingsValues) => {
    const problem = errors[name];
    return problem && t(problem);
  };

  return (
    <SideCard title={t("settings.title")}>
      <form ref={form} onSubmit={submit} onChange={changed} className="space-y-4">
        <div className={PAIR}>
          <Field label={t("settings.firstOt")} name="startTime" type="time" defaultValue={toTimeInput(values.startTime)} error={error("startTime")} />
          <Field
            label={t(pool ? "settings.dynamicLanes" : "settings.zones")}
            name="lanes"
            type="number"
            min={1}
            max={10}
            defaultValue={values.lanes}
            error={error("lanes")}
            hint={pool ? undefined : t("settings.zonesHint")}
          />
        </div>
        <Segmented
          label={t("settings.spacing")}
          name="spacingMode"
          defaultValue={values.spacingMode}
          onChange={(v) => setSpacing(v as SettingsValues["spacingMode"])}
          options={[
            { value: "FIXED", label: t("settings.spacingFixed") },
            { value: "DIVE_TIME", label: t("settings.spacingDiveTime") },
          ]}
        />
        <div className={PAIR}>
          <Field
            label={t(spacing === "DIVE_TIME" ? "settings.intervalNoTime" : "settings.interval")}
            name="intervalMin"
            type="number"
            min={1}
            defaultValue={values.intervalMin}
            error={error("intervalMin")}
            hint={spacing === "DIVE_TIME" ? t("settings.minutes") : undefined}
          />
          {spacing === "DIVE_TIME" ? (
            <Field
              label={t("settings.buffer")}
              name="bufferMin"
              type="number"
              min={0}
              defaultValue={values.bufferMin}
              error={error("bufferMin")}
              hint={t("settings.bufferHint")}
            />
          ) : (
            hidden("bufferMin")
          )}
        </div>
        <div className={PAIR}>
          <SelectField label={t("settings.sortBy")} name="sortBy" defaultValue={values.sortBy}>
            {(["AP", "PB", "DIVE_TIME", "NAME", "REGISTRATION"] as const).map((v) => (
              <option key={v} value={v}>
                {t(`settings.sortBy.${v}`)}
              </option>
            ))}
          </SelectField>
          <SelectField label={t("settings.direction")} name="sortDir" defaultValue={values.sortDir}>
            {(["ASC", "DESC", "VALLEY", "HILL", "ALTERNATE"] as const).map((v) => (
              <option key={v} value={v}>
                {t(`settings.direction.${v}`)}
              </option>
            ))}
          </SelectField>
        </div>
        <Field
          label={t("settings.halftime")}
          name="halftimeBreakMin"
          type="number"
          min={0}
          defaultValue={values.halftimeBreakMin}
          hint={t("settings.halftimeHint")}
          error={error("halftimeBreakMin")}
        />

        <details
          open={moreOpen || moreError}
          onToggle={(e) => onMoreToggle(e.currentTarget.open)}
          className="rounded-lg ring-1 ring-line-strong"
        >
          <summary className="flex min-h-10 cursor-pointer items-center justify-center gap-1 px-3 text-sm font-semibold">
            {t("settings.more")}
          </summary>
          <div className="space-y-4 border-t border-line p-3">
            {pool ? (
              <div className={PAIR}>
                <Field
                  label={t(spacing === "DIVE_TIME" ? "settings.staIntervalNoTime" : "settings.staInterval")}
                  name="staIntervalMin"
                  type="number"
                  min={1}
                  defaultValue={values.staIntervalMin}
                  error={error("staIntervalMin")}
                />
                <Field label={t("settings.staZones")} name="staLanes" type="number" min={1} max={10} defaultValue={values.staLanes} error={error("staLanes")} />
              </div>
            ) : (
              <>
                {hidden("staIntervalMin")}
                {hidden("staLanes")}
              </>
            )}
            <div className={PAIR}>
              <Field
                label={t(pool ? "settings.firstLane" : "settings.firstZone")}
                name="firstLane"
                type="number"
                min={1}
                max={10}
                defaultValue={values.firstLane}
                error={error("firstLane")}
              />
              {pool ? (
                <Field
                  label={t("settings.firstStaZone")}
                  name="staFirstLane"
                  type="number"
                  min={1}
                  max={10}
                  defaultValue={values.staFirstLane}
                  error={error("staFirstLane")}
                />
              ) : (
                hidden("staFirstLane")
              )}
            </div>
            {spacing === "DIVE_TIME" ? (
              <SelectField label={t("settings.round")} name="roundToMin" defaultValue={values.roundToMin}>
                {[1, 5, 10].map((n) => (
                  <option key={n} value={n}>
                    {t("settings.roundMinutes", { n })}
                  </option>
                ))}
              </SelectField>
            ) : (
              hidden("roundToMin")
            )}
            {maxStarts > 1 ? (
              <>
                <RadioGroup
                  stacked
                  label={t("settings.secondStarts")}
                  name="scheduleMode"
                  defaultValue={values.scheduleMode}
                  options={[
                    { value: "ROUNDS", label: t("settings.twoRounds"), description: t("settings.twoRoundsHint") },
                    { value: "SINGLE", label: t("settings.singleList"), description: t("settings.singleListHint") },
                  ]}
                />
                <RadioGroup
                  stacked
                  label={t("settings.round2")}
                  name="round2Order"
                  defaultValue={values.round2Order}
                  options={[
                    { value: "ROUND1_ORDER", label: t("settings.round2Same"), description: t("settings.round2SameHint") },
                    { value: "SORTED", label: t("settings.round2Sorted") },
                  ]}
                />
                <div className={PAIR}>
                  <Field
                    label={t("settings.roundBreak")}
                    name="roundBreakMin"
                    type="number"
                    min={0}
                    defaultValue={values.roundBreakMin}
                    hint={t("settings.roundBreakHint")}
                    error={error("roundBreakMin")}
                  />
                  <Field
                    label={t("settings.recovery")}
                    name="minRecoveryMin"
                    type="number"
                    min={0}
                    defaultValue={values.minRecoveryMin}
                    hint={t("settings.recoveryHint")}
                    error={error("minRecoveryMin")}
                  />
                </div>
              </>
            ) : (
              <>
                {hidden("scheduleMode")}
                {hidden("round2Order")}
                {hidden("roundBreakMin")}
                {hidden("minRecoveryMin")}
              </>
            )}
            <RadioGroup
              stacked
              label={t("settings.group")}
              name="groupBy"
              defaultValue={values.groupBy}
              onChange={(v) => setGroupBy(v as SettingsValues["groupBy"])}
              options={[
                { value: "DISCIPLINE", label: t("settings.groupDiscipline"), description: t("settings.groupDisciplineHint") },
                {
                  value: "MIXED",
                  label: t("settings.groupMixed"),
                  description: t(pool ? "settings.groupMixedHintPool" : "settings.groupMixedHintDepth"),
                },
              ]}
            />
            <input type="hidden" name="blockOrder" value={blockOrder.join(",")} />
            {(groupBy === "DISCIPLINE" || pool) && <BlockOrder order={blockOrder} type={values.type} onChange={setBlockOrder} />}
            <SelectField label={t("settings.gender")} name="genderOrder" defaultValue={values.genderOrder}>
              <option value="NONE">{t("settings.genderNone")}</option>
              <option value="F_FIRST">{t("settings.genderWomen")}</option>
              <option value="M_FIRST">{t("settings.genderMen")}</option>
            </SelectField>
            <Segmented
              label={t("settings.clock")}
              name="timeFormat"
              defaultValue={values.timeFormat}
              options={[
                { value: "24h", label: "13:30" },
                { value: "12h", label: "1:30 PM" },
              ]}
            />
            <Segmented
              label={t("settings.country")}
              name="countryFormat"
              defaultValue={values.countryFormat}
              options={[
                { value: "CODE", label: t("settings.countryCode") },
                { value: "NAME", label: t("settings.countryName") },
              ]}
            />
          </div>
        </details>

        <div className="grid gap-2">
          <Button type="submit" variant={pending || manualOrder ? "primary" : "secondary"}>
            <SortIcon /> {t("list.resort")}
          </Button>
          {pending && <p className="text-xs text-muted">{t("settings.pending")}</p>}
        </div>
      </form>
    </SideCard>
  );
}
