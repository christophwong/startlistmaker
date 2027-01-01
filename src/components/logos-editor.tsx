import { useState } from "react";
import { t } from "~/i18n";
import { msg, msgId, type Msg } from "~/i18n/message";
import {
  defaultSheets,
  logosAt,
  MAX_LOGOS,
  MAX_LOGOS_TOTAL,
  MAX_SCALE,
  MIN_SCALE,
  PLACES,
  type Logo,
  type LogoPlace,
} from "~/lib/export/logos";
import type { SheetKind } from "~/lib/export/table";
import { LOGO_ACCEPT, LogoError, readLogo } from "~/lib/import/image";
import type { Action } from "~/state/store";
import { ArrowIcon, TrashIcon } from "./icons";
import { Alert, Button, buttonClass, cx } from "./ui";

const selectClass =
  "min-h-9 cursor-pointer rounded-md border-0 bg-field px-1.5 text-sm ring-1 ring-inset ring-line-strong focus:ring-2 focus:ring-accent";

function AddButton({ label, multiple, onFiles }: { label: string; multiple?: boolean; onFiles(files: File[]): void }) {
  return (
    <label className={cx(buttonClass("secondary", "sm"), "cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-accent")}>
      {label}
      <input
        type="file"
        accept={LOGO_ACCEPT}
        multiple={multiple}
        className="sr-only"
        onChange={(e) => {
          onFiles([...(e.target.files ?? [])]);
          e.target.value = "";
        }}
      />
    </label>
  );
}

/**
 * Header logos (competition, AIDA) beside the title and sponsor logos after
 * the list, each ticked for the sheets it prints on (the one previewed is
 * `sheet`). Images are read and re-encoded in this browser.
 */
export function LogosEditor({
  logos,
  saved,
  sheet,
  dispatch,
}: {
  logos: Logo[];
  /** The ones remembered on this device, offered when this list has none (a project saved without logos). */
  saved: Logo[];
  sheet: SheetKind;
  dispatch(a: Action): void;
}) {
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Msg[]>([]);
  const onSheet = t("logos.onSheet", { sheet });

  const add = async (files: File[], place: (i: number) => LogoPlace) => {
    if (!files.length) return;
    setBusy(true);
    const problems: Msg[] = [];
    const added: Omit<Logo, "id">[] = [];
    let total = logos.reduce((sum, l) => sum + l.src.length, 0);
    for (const file of files) {
      if (logos.length + added.length >= MAX_LOGOS) {
        problems.push(msg("logos.error.tooMany", { max: MAX_LOGOS, file: file.name }));
        continue;
      }
      try {
        const image = await readLogo(file);
        if (total + image.src.length > MAX_LOGOS_TOTAL) {
          problems.push(msg("logos.error.total", { file: file.name }));
          continue;
        }
        total += image.src.length;
        const at = place(added.length);
        // Added while another sheet is previewed: it shows there too, so it doesn't seem to vanish.
        const sheets = defaultSheets(at);
        added.push({ ...image, place: at, scale: 100, sheets: sheets.includes(sheet) ? sheets : [...sheets, sheet] });
      } catch (e) {
        problems.push(e instanceof LogoError ? e.msg : msg("logos.error.unreadable", { file: file.name }));
      }
    }
    if (added.length) dispatch({ type: "addLogos", logos: added });
    setErrors(problems);
    setBusy(false);
  };

  // The first header logo goes left of the title, the next ones right.
  const hasLeft = logos.some((l) => l.place === "HEADER_LEFT");
  const headerPlace = (i: number): LogoPlace => (!hasLeft && i === 0 ? "HEADER_LEFT" : "HEADER_RIGHT");

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted">{t("logos.remembered")}</p>
      <div className="flex flex-wrap items-center gap-2">
        {logos.length === 0 && saved.length > 0 && (
          <Button size="sm" onClick={() => dispatch({ type: "addLogos", logos: saved.map(({ id: _, ...l }) => l) })}>
            {t("logos.useLast", { n: saved.length })}
          </Button>
        )}
        <AddButton label={t("logos.addHeader")} multiple onFiles={(f) => void add(f, headerPlace)} />
        <AddButton label={t("logos.addSponsors")} multiple onFiles={(f) => void add(f, () => "SPONSORS")} />
        {busy && <span className="text-sm text-muted">{t("logos.adding")}</span>}
      </div>
      {errors.length > 0 && (
        <Alert tone="error">
          {errors.map((e) => (
            <p key={msgId(e)}>{t(e)}</p>
          ))}
        </Alert>
      )}
      {logos.length > 0 && (
        <ul className="divide-y divide-line rounded-lg ring-1 ring-line">
          {PLACES.flatMap((p) => logosAt(logos, p)).map((l) => {
            const same = logosAt(logos, l.place);
            const i = same.indexOf(l);
            const on = l.sheets.includes(sheet);
            return (
              <li key={l.id} className="flex flex-wrap items-center gap-2 p-2">
                <img
                  src={l.src}
                  alt=""
                  className={cx("h-10 w-16 shrink-0 rounded bg-white object-contain ring-1 ring-line", !on && "opacity-40")}
                />
                <span className="min-w-0 flex-1 truncate text-sm" title={l.name}>
                  {l.name}
                </span>
                <span className="flex">
                  <Button variant="ghost" size="sm" aria-label={t("logos.moveLeft", { logo: l.name })} disabled={i === 0} onClick={() => dispatch({ type: "moveLogo", id: l.id, by: -1 })}>
                    <ArrowIcon dir="left" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={t("logos.moveRight", { logo: l.name })}
                    disabled={i === same.length - 1}
                    onClick={() => dispatch({ type: "moveLogo", id: l.id, by: 1 })}
                  >
                    <ArrowIcon />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={t("logos.remove", { logo: l.name })}
                    // Removing a logo takes it off every sheet; unticking leaves it off just this one.
                    onClick={() =>
                      confirm(t("logos.removeConfirm", { logo: l.name, option: onSheet })) && dispatch({ type: "removeLogo", id: l.id })
                    }
                  >
                    <TrashIcon />
                  </Button>
                </span>
                {/* Settings on a line of their own under the name. */}
                <div className="flex basis-full flex-wrap items-center gap-x-3 gap-y-1">
                  <label className="flex min-h-9 items-center gap-1.5 text-sm">
                    <input
                      type="checkbox"
                      className="size-4 accent-accent"
                      aria-label={t("logos.onSheetOf", { option: onSheet, logo: l.name })}
                      checked={on}
                      onChange={(e) =>
                        dispatch({
                          type: "updateLogo",
                          id: l.id,
                          patch: { sheets: e.target.checked ? [...l.sheets, sheet] : l.sheets.filter((s) => s !== sheet) },
                        })
                      }
                    />
                    {onSheet}
                  </label>
                  <select
                    aria-label={t("logos.placeOf", { logo: l.name })}
                    className={selectClass}
                    value={l.place}
                    onChange={(e) => dispatch({ type: "updateLogo", id: l.id, patch: { place: e.target.value as LogoPlace } })}
                  >
                    {PLACES.map((p) => (
                      <option key={p} value={p}>
                        {t(`logos.place.${p}`)}
                      </option>
                    ))}
                  </select>
                  <label className="flex min-h-9 items-center gap-2 text-sm">
                    {t("logos.size")}
                    <input
                      type="range"
                      aria-label={t("logos.sizeOf", { logo: l.name })}
                      className="w-24 accent-accent"
                      min={MIN_SCALE}
                      max={MAX_SCALE}
                      step={5}
                      value={l.scale}
                      onChange={(e) => dispatch({ type: "updateLogo", id: l.id, patch: { scale: Number(e.target.value) } })}
                    />
                    <span className="w-10 text-right text-muted tabular-nums">{l.scale}%</span>
                  </label>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
