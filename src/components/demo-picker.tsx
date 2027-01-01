import { useState } from "react";
import { Modal } from "~/components/modal";
import { Button, cx } from "~/components/ui";
import { t } from "~/i18n";
import type { SampleKind, SampleStarts } from "~/samples";

/** Pick which sample start list to open: pool or depth, one or two starts. */

function Choice<T extends string | number>({
  legend,
  name,
  value,
  options,
  onChange,
}: {
  legend: string;
  name: string;
  value: T;
  options: { value: T; label: string; description?: string }[];
  onChange(v: T): void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">{legend}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {options.map((o) => (
          <label
            key={o.value}
            className={cx(
              "flex cursor-pointer gap-3 rounded-lg p-3 ring-1",
              o.value === value
                ? "bg-accent-soft ring-2 ring-accent"
                : "bg-surface ring-line-strong hover:bg-sunken",
            )}
          >
            <input
              type="radio"
              name={name}
              checked={o.value === value}
              onChange={() => onChange(o.value)}
              className="mt-0.5 accent-accent"
            />
            <span>
              <span className="block text-sm font-medium">{o.label}</span>
              {o.description && <span className="block text-xs text-muted">{o.description}</span>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function DemoPicker({
  open,
  initialKind = "depth",
  onClose,
  onOpen,
}: {
  open: boolean;
  /** Preselected by the Depth demo / Pool demo button that opened it. */
  initialKind?: SampleKind;
  onClose(): void;
  onOpen(kind: SampleKind, starts: SampleStarts): void;
}) {
  const [kind, setKind] = useState<SampleKind>(initialKind);
  const [starts, setStarts] = useState<SampleStarts>(2);
  const depth = kind === "depth";

  return (
    <Modal open={open} onClose={onClose} title={t("demo.title")} className="w-[min(34rem,calc(100vw-2rem))]">
      <p className="text-sm text-ink-2">{t("demo.intro")}</p>
      <Choice<SampleKind>
        legend={t("demo.competition")}
        name="demo-kind"
        value={kind}
        onChange={setKind}
        options={[
          { value: "depth", label: t("type.name", { type: "DEPTH" }), description: t("demo.depthHint") },
          { value: "pool", label: t("type.name", { type: "POOL" }), description: t("demo.poolHint") },
        ]}
      />
      <Choice<SampleStarts>
        legend={t(depth ? "demo.days" : "demo.startsPerAthlete")}
        name="demo-starts"
        value={starts}
        onChange={setStarts}
        options={
          depth
            ? [
                { value: 1, label: t("demo.nDays", { n: 1 }) },
                { value: 2, label: t("demo.nDays", { n: 2 }), description: t("demo.twoDaysHint") },
              ]
            : [
                { value: 1, label: t("count.starts", { n: 1 }) },
                { value: 2, label: t("count.starts", { n: 2 }), description: t("demo.twoStartsHint") },
              ]
        }
      />
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          {t("common.cancel")}
        </Button>
        <Button onClick={() => onOpen(kind, starts)}>{t("demo.open")}</Button>
      </div>
    </Modal>
  );
}
