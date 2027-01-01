import { useState } from "react";
import { COMMON_REMARKS, remarkRows } from "~/lib/import/remarks";
import { MAX_RESULT_CELL, type Results } from "~/lib/import/results";
import type { Action } from "~/state/store";
import { Modal } from "./modal";
import { Button } from "./ui";

const CODES_LIST = "common-remarks";

/** A button that opens every result's remark as a text box: any text, with the common codes as suggestions. */
export function RemarksEditor({ results, dispatch }: { results: Results; dispatch(a: Action): void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" className="w-full" onClick={() => setOpen(true)}>
        Edit remarks
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Edit remarks"
        description="Type any remark, or pick a common code. It prints exactly as you write it."
      >
        {open && (
          <>
            <details className="text-sm">
              <summary className="cursor-pointer font-medium">Common codes</summary>
              <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                {COMMON_REMARKS.map((r) => (
                  <div key={r.code} className="contents">
                    <dt className="font-medium">{r.code}</dt>
                    <dd className="text-muted">{r.meaning}</dd>
                  </div>
                ))}
              </dl>
            </details>
            <datalist id={CODES_LIST}>
              {COMMON_REMARKS.map((r) => (
                <option key={r.code} value={r.code} label={r.meaning} />
              ))}
            </datalist>
            <ul className="divide-y divide-line-soft">
              {remarkRows(results).map((r, i) => (
                <li key={i} className="grid items-center gap-x-4 gap-y-1 py-2 sm:grid-cols-[1fr_16rem]">
                  <p className="min-w-0 text-sm break-words">
                    <span className="font-medium">{r.name}</span>{" "}
                    <span className="text-muted">{[r.discipline, r.rp, r.card].filter(Boolean).join(" · ")}</span>
                  </p>
                  {/* Saves when it loses focus or on Enter. Remounted when the stored remark changes. */}
                  <input
                    key={r.remark}
                    defaultValue={r.remark}
                    aria-label={`Remark for ${r.name}, ${r.discipline}`}
                    list={CODES_LIST}
                    maxLength={MAX_RESULT_CELL}
                    autoCapitalize="none"
                    spellCheck={false}
                    className="block min-h-11 w-full rounded-lg bg-field px-3 text-base ring-1 ring-line-strong ring-inset focus:ring-2 focus:ring-accent sm:min-h-10 sm:text-sm"
                    onBlur={(e) => e.target.value.trim() !== r.remark && dispatch({ type: "remark", row: i, text: e.target.value })}
                    onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                  />
                </li>
              ))}
            </ul>
            <Button className="w-full sm:w-auto" onClick={() => setOpen(false)}>
              Done
            </Button>
          </>
        )}
      </Modal>
    </>
  );
}
