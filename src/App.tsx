import { lazy, Suspense, useCallback, useEffect, useReducer, useRef, useState } from "react";
import { CONTACT_EMAIL, contactUrl } from "~/app-info";
import { DAY_PANEL_ID, DayTabs, dayTabId } from "~/components/day-tabs";
import { HelpDialog } from "~/components/help";
import { ChevronIcon, GlobeIcon, HelpIcon, LockIcon, MoonIcon, MoreIcon, SunIcon, TrashIcon } from "~/components/icons";
import { BetaTag, LanguageList } from "~/components/language-menu";
import { NOT_ON_LIST_ID } from "~/components/not-on-list";
import { Popover } from "~/components/popover";
import { LogoMark, PrivacyText } from "~/components/shell";
import { Toast } from "~/components/toast";
import { Button, buttonClass, cx } from "~/components/ui";
import { EventHeader, ImportBar, WorkspaceTabs } from "~/components/workspace";
import { locale, t, useLanguage } from "~/i18n";
import { LANGUAGES } from "~/i18n/languages";
import type { MessageKey } from "~/i18n/message";
import { loadSample, type SampleKind } from "~/samples";
import { clearStorage, downloadProject, getRemember, openingState, saveLogos, saveState, setRemember } from "~/state/persist";
import { formatEventDate } from "~/lib/format";
import { dayList, initialState, reachable, reducer, startsOf, type Step } from "~/state/store";
import { DataStep } from "~/steps/DataStep";
import { FinalStep } from "~/steps/FinalStep";
import { ListStep } from "~/steps/ListStep";
import { StartStep } from "~/steps/StartStep";
import { applyTheme, getTheme } from "~/theme";

// Only organizers who print judge or safety sheets open it, so it stays out of the main chunk.
const OfficialsStep = lazy(() => import("~/steps/OfficialsStep").then((m) => ({ default: m.OfficialsStep })));
// Opened only when the columns need a look, so it stays out of the main chunk too.
const ColumnsDrawer = lazy(() => import("~/components/columns-drawer").then((m) => ({ default: m.ColumnsDrawer })));

/** None of them is a gate: the list is built on upload, and fixes happen from it. */
const TABS: [Step, MessageKey][] = [
  ["list", "tabs.list"],
  ["data", "tabs.athletes"],
  ["final", "tabs.print"],
];

export default function App() {
  const [state, dispatch] = useReducer(reducer, initialState, openingState);
  const [remember, setRememberState] = useState(getRemember);
  const [theme, setTheme] = useState(getTheme);
  const language = useLanguage();
  const { short: languageShort, beta } = LANGUAGES.find((l) => l.id === language)!;
  const [help, setHelp] = useState(false);
  const [columns, setColumns] = useState(false);
  // A column matched by its values is pointed out until Columns has been opened once for this file.
  const [columnsSeen, setColumnsSeen] = useState<string | null>(null);
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => saveState(state, remember), [state, remember]);
  useEffect(() => saveLogos(state.savedLogos), [state.savedLogos]);

  const hasData = !!state.source || state.registrations.length > 0 || !!state.results;

  // startlistmaker.online/#demo (or #demo-pool) opens a sample start list.
  // On first load it never replaces real work; a later click on such a link asks.
  const hasWork = useRef(false);
  hasWork.current = hasData;
  useEffect(() => {
    const open = (initial: boolean) => {
      const m = location.hash.match(/^#demo(?:-(pool|depth))?$/);
      if (!m) return;
      history.replaceState(null, "", location.pathname);
      if (hasWork.current && (initial || !confirm(t("header.demoConfirm")))) return;
      void loadSample((m[1] ?? "depth") as SampleKind).then((s) =>
        dispatch({ type: "demo", filename: s.filename, table: s.table, event: s.event }),
      );
    };
    open(true);
    const onHash = () => open(false);
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  // Closing the tab loses work that isn't remembered, so the browser asks first (not for a demo).
  const atRisk = hasData && !state.demo && !remember;
  useEffect(() => {
    if (!atRisk) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [atRisk]);

  // Move focus to the new step so screen readers and keyboards follow along.
  useEffect(() => {
    mainRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0 });
  }, [state.step]);

  const toggleRemember = (value: boolean) => {
    setRememberState(value);
    setRemember(value, state);
  };
  const clearAll = () => {
    if (!confirm(t("header.clearAllConfirm"))) return;
    clearStorage();
    setRememberState(false);
    dispatch({ type: "reset" });
  };
  // Remembered logos can be cleared too, even with no list open.
  const canClear = hasData || state.savedLogos.length > 0;
  const workspace = state.step !== "start";
  const showDayTabs =
    state.twoDay && (state.step === "data" || state.step === "list" || state.step === "final" || state.step === "officials");
  const openColumns = () => {
    setColumns(true);
    setColumnsSeen(state.source?.filename ?? null);
  };
  // "N not on the list": the tray is at the top of the start list.
  const showWaiting = () => {
    dispatch({ type: "step", step: "list" });
    setTimeout(() => {
      const tray = document.getElementById(NOT_ON_LIST_ID);
      tray?.scrollIntoView({ block: "center", behavior: "smooth" });
      tray?.focus({ preventScroll: true });
    }, 50);
  };
  const saveProject = () => downloadProject(state);
  const undo = useCallback(() => dispatch({ type: "undo" }), []);
  const dismiss = useCallback(() => dispatch({ type: "dismiss" }), []);
  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    applyTheme(next, true);
    setTheme(next);
  };

  const themeLabel = t(theme === "dark" ? "header.lightMode" : "header.darkMode");
  const ThemeIcon = theme === "dark" ? SunIcon : MoonIcon;
  const sessionLabel = t(remember ? "header.sessionSaved" : "header.sessionTemporary");
  const dataItems = (close: () => void) => (
    <div className="space-y-3">
      <label className="flex items-start gap-2">
        <input
          type="checkbox"
          checked={remember}
          onChange={(e) => toggleRemember(e.target.checked)}
          className="mt-1 accent-accent"
        />
        <span>
          <span className="block font-medium">{t("header.remember")}</span>
          <span className="block text-xs text-muted">{t(remember ? "header.rememberOn" : "header.rememberOff")}</span>
        </span>
      </label>
      <Button
        variant="secondary"
        size="sm"
        className="w-full text-err-fg"
        onClick={() => {
          close();
          clearAll();
        }}
      >
        <TrashIcon /> {t("header.clearAll")}
      </Button>
    </div>
  );
  const iconButton =
    "inline-flex size-11 items-center justify-center rounded-lg text-ink-2 hover:bg-sunken focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:size-10";

  return (
    <div className="pb-16">
      <header className="no-print border-b border-line bg-surface">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={() => dispatch({ type: "step", step: "start" })}
            className="flex min-w-0 items-center gap-2.5 text-left"
          >
            <LogoMark />
            <span className="truncate text-lg font-semibold tracking-tight">Start List Maker</span>
          </button>

          <div className="hidden items-center gap-1 text-sm whitespace-nowrap lg:flex">
            <Popover
              className="mr-2 inline-flex min-h-8 items-center gap-1.5 rounded-full bg-ok-bg px-3 text-xs font-medium text-ok-fg ring-1 ring-inset ring-ok-line"
              label={
                <>
                  <LockIcon className="size-3.5" /> {t("header.localOnly")}
                </>
              }
              panelClassName="w-80"
            >
              {() => <PrivacyText />}
            </Popover>
            <button type="button" onClick={toggleTheme} aria-label={themeLabel} title={themeLabel} className={iconButton}>
              <ThemeIcon />
            </button>
            <Popover
              ariaLabel={`${t("header.language")}: ${languageShort}${beta ? ` ${t("header.languageBeta")}` : ""}`}
              className={buttonClass("ghost", "sm")}
              panelClassName="w-60!"
              label={
                <>
                  <GlobeIcon /> {languageShort} {beta && <BetaTag />}
                </>
              }
            >
              {(close) => <LanguageList onPicked={close} />}
            </Popover>
            <Button variant="ghost" size="sm" onClick={() => setHelp(true)} aria-haspopup="dialog">
              {t("header.help")}
            </Button>
            {hasData && (
              <Button variant="ghost" size="sm" onClick={saveProject} title={t("common.saveProjectHint")}>
                {t("common.saveProject")}
              </Button>
            )}
            {canClear && (
              <Popover
                className={buttonClass("ghost", "sm")}
                label={
                  <>
                    {sessionLabel}
                    <ChevronIcon dir="down" className="size-3.5" />
                  </>
                }
              >
                {dataItems}
              </Popover>
            )}
          </div>

          <div className="flex items-center gap-1 lg:hidden">
            <Popover
              ariaLabel={t("header.localOnlyLabel")}
              className={cx(iconButton, "text-ok-fg")}
              label={<LockIcon />}
              panelClassName="w-80"
            >
              {() => <PrivacyText />}
            </Popover>
            <Popover ariaLabel={t("header.menu")} className={iconButton} label={<MoreIcon />}>
              {(close) => (
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      close();
                      setHelp(true);
                    }}
                    aria-haspopup="dialog"
                    className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 font-medium hover:bg-sunken"
                  >
                    <HelpIcon /> {t("header.help")}
                  </button>
                  <button
                    type="button"
                    onClick={toggleTheme}
                    className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 font-medium hover:bg-sunken"
                  >
                    <ThemeIcon /> {themeLabel}
                  </button>
                  <div className={cx("border-t border-line-soft pt-2", hasData && "border-b pb-1")}>
                    <p className="flex items-center gap-2 px-2 pb-1 text-xs font-semibold text-muted">
                      <GlobeIcon /> {t("header.language")}
                    </p>
                    <LanguageList onPicked={close} />
                  </div>
                  {hasData && (
                    <button
                      type="button"
                      onClick={() => {
                        close();
                        saveProject();
                      }}
                      className="flex min-h-11 w-full flex-col justify-center rounded-lg px-2 text-left hover:bg-sunken"
                    >
                      <span className="font-medium">{t("common.saveProject")}</span>
                      <span className="text-xs text-muted">{t("common.saveProjectHint")}</span>
                    </button>
                  )}
                  {canClear && (
                    <div className="mt-1 border-t border-line-soft px-2 pt-3">
                      <p className="mb-2 text-xs font-semibold tracking-wide text-muted uppercase">{sessionLabel}</p>
                      {dataItems(close)}
                    </div>
                  )}
                </div>
              )}
            </Popover>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {workspace && (
          <>
            <WorkspaceTabs
              // The judge and safety names screen is part of Print & export.
              current={state.step === "officials" ? "final" : state.step}
              onStep={(step) => dispatch({ type: "step", step })}
              tabs={TABS.map(([step, label]) => ({ step, label: t(label), enabled: reachable(state, step) }))}
            />
            <EventHeader state={state} dispatch={dispatch} />
            <ImportBar
              state={state}
              columnsDot={state.inferred.length > 0 && columnsSeen !== state.source?.filename}
              onColumns={openColumns}
              onNotOnList={showWaiting}
            />
            <div className="mt-5" />
          </>
        )}

        {showDayTabs && (
          <DayTabs
            value={state.day}
            onChange={(day) => dispatch({ type: "day", day })}
            tabs={([1, 2] as const).map((day) => {
              const date = dayList(state, day)?.date;
              return { day, date: date ? formatEventDate(date, locale()) : "", starts: startsOf({ ...state, day }).length };
            })}
          />
        )}

        <main
          ref={mainRef}
          tabIndex={-1}
          className="outline-none"
          {...(showDayTabs && { id: DAY_PANEL_ID, role: "tabpanel", "aria-labelledby": dayTabId(state.day) })}
        >
          {state.step === "start" && <StartStep dispatch={dispatch} onHelp={() => setHelp(true)} />}
          {/* Keyed by day: a day's sort column and open panels aren't the other day's. */}
          {state.step === "data" && <DataStep key={state.day} state={state} dispatch={dispatch} />}
          {state.step === "list" && <ListStep key={state.day} state={state} dispatch={dispatch} onColumns={openColumns} />}
          {state.step === "final" && <FinalStep key={state.day} state={state} dispatch={dispatch} />}
          {state.step === "officials" && (
            <Suspense fallback={<p className="text-muted">{t("common.loading")}</p>}>
              <OfficialsStep key={state.day} state={state} dispatch={dispatch} />
            </Suspense>
          )}
        </main>

        <HelpDialog open={help} onClose={() => setHelp(false)} />
        {columns && state.source && (
          <Suspense fallback={null}>
            <ColumnsDrawer state={state} dispatch={dispatch} open onClose={() => setColumns(false)} />
          </Suspense>
        )}
        <Toast notice={state.notice} onUndo={undo} onDismiss={dismiss} />

        <footer className="no-print mt-16 border-t border-line pt-4 text-xs text-muted">
          © 2026 Christoph Wong · {t("footer.about")} ·{" "}
          <a className="hover:text-ink hover:underline" href={contactUrl("Start List Maker")}>
            {t("footer.feedback", { email: CONTACT_EMAIL })}
          </a>
        </footer>
      </div>
    </div>
  );
}
