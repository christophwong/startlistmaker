import type { ReactNode } from "react";
import { APP_VERSION, CONTACT_EMAIL, contactUrl } from "~/app-info";
import { Modal } from "~/components/modal";
import { SampleDownloads } from "~/components/sample-downloads";
import { FIELDS } from "~/lib/import/columns";

/** The full how-to; opened from the header on any tab, or from "How it works" on the home page. */

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-base">{title}</h3>
      <div className="space-y-2 text-sm text-ink-2">{children}</div>
    </section>
  );
}

export function HelpDialog({ open, onClose }: { open: boolean; onClose(): void }) {
  return (
    <Modal open={open} onClose={onClose} title="Help">
      <Section title="How it works">
        <ol className="list-decimal space-y-1 pl-5">
          <li>
            <strong>Upload:</strong> choose or drop your Google Forms export, paste it from Google Sheets, open a saved project,
            or enter athletes by hand. Your start list is ready in seconds, and pool or depth is worked out from the
            disciplines in the file. If no column holds the name, discipline or AP, you're asked which one does.
          </li>
          <li>
            <strong>Start list:</strong> name the event and set its date and location at the top. If an athlete's entry needs
            a fix (a missing AP, say), it's shown above the list: correct it there and “Add to list”. Set the first OT, interval or dive time +
            buffer, lanes or zones, and breaks; times change as you type, and order settings apply on “Re-sort list”. Drag rows
            or sort by a column; click an AP to change it. A start's ⋯ menu (Move on a phone) moves it to a position, adds a
            break after it, or removes this start only. Most changes can be taken back with Undo.
          </li>
          <li>
            <strong>Athletes:</strong> the full spreadsheet of what the file gave. Red cells keep a start off the list, and
            amber ones are only warnings. “Put back” returns a start that was removed from the list.
          </li>
          <li>
            <strong>Columns</strong> (above the list) shows which column of the file holds what. Change one under “Use as” and
            the list is rebuilt; your edits to athletes are kept.
          </li>
          <li>
            <strong>Print & export:</strong> add logos if you like (competition and AIDA beside the title, sponsors after the list
            or under the title), each with its own size and the sheets it prints on, then print or save as PDF, or download CSV
            or Excel. Under <strong>Sheet</strong>, the same list also prints as a judge sheet or a results sheet (forms with
            blank columns judges fill in by hand on the day) and as a safety schedule. Under <strong>On the sheet</strong>,
            untick a column to leave it off or type a new header; each sheet keeps its own, and print, CSV and Excel all follow.
            For a pool measured in yards, tick <strong>Yards → meters guide</strong> to print a conversion table for judges.
            The lane numbers printed start from <strong>First dynamic lane</strong> and <strong>First STA zone</strong> in More
            settings. <strong>Set judge & safety names</strong> fills in the judges, safety divers, deck and warm-up crew:
            select starts (by break, discipline or zone), type the names once, and apply. Names stay with the zone and OT, not
            the diver.
          </li>
        </ol>
      </Section>

      <Section title="After the competition: results">
        <p>
          On Print & export, pick Results under <strong>Sheet</strong> and download it as CSV or Excel. Fill in RP, Result
          (the card), Remark and Points, then choose <strong>Upload filled-in results</strong> there, or <strong>Upload results</strong> on the
          home page if the start list is no longer open. The results print on the same sheet as the start list, with your
          logos, in the order of the file.
        </p>
        <p>
          Any CSV or Excel file works if it has one row per dive and columns named Diver Name, Discipline and RP. Its other columns
          are printed too, except contact details; untick one under <strong>On the sheet</strong> to leave it off. Points and
          rankings are printed as they are in the file, not calculated.
        </p>
        <p>
          Remarks are printed exactly as written. To add or change one after the upload, choose <strong>Edit remarks</strong>:
          type anything you like, or pick a common code such as ok or dqsp.
        </p>
      </Section>

      <Section title="Getting your Google Forms export">
        <p>
          <strong>Google Forms:</strong> open Responses → ⋮ → Download responses (.csv), then choose that file on the home
          page. Excel files (.xlsx) work too.
        </p>
        <p>
          <strong>Google Sheets:</strong> in the form's linked sheet, select everything (Ctrl/⌘ + A), copy, and use “Paste
          from Sheets”.
        </p>
      </Section>

      <Section title="What your file needs">
        <p>
          One row per athlete. Columns are matched by their question titles (for example “Start 1 - Discipline” or
          “Discipline | Day 1”). A discipline column with an unusual title is found by its answers (CWT, FIM, STA…). You can
          fix the matching under Columns. Only name, discipline and AP are required.
        </p>
        <ul className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
          {FIELDS.map((f) => (
            <li key={f.key}>{f.label}</li>
          ))}
        </ul>
        <p>
          Sample files to use as a template:{" "}
          <SampleDownloads />
          . The athletes in them are made up.
        </p>
      </Section>

      <Section title="Saving your work">
        <p>
          <strong>Save project</strong> (in the header, and on Print & export) downloads a .json file with everything:
          athletes, settings, the order and logos. To carry on later, use “Open a project” on the home page.
        </p>
        <p>
          Your work is kept in this tab until you close it. In the “Temporary session” menu in the header, check “Remember on this device” to keep it
          after the tab closes, and use “Clear all data” to remove it at once.
        </p>
        <p>
          <strong>Your logos</strong> are always remembered on this device, with their places and sizes, and every new list starts
          with them. Remove them under Print & export → Logos, or with “Clear all data”.
        </p>
      </Section>

      <Section title="Privacy">
        <p>
          Files are read and start lists are built entirely on your device. Your start lists and athletes' details are
          never uploaded, stored on a server or shared, and there's no account. Like most websites, the site may keep
          basic visit data, such as pages loaded and browser type, to keep it running and secure.
        </p>
      </Section>

      <Section title="Questions and feedback">
        <p>
          For help, a feature request or a problem, email{" "}
          <a className="font-semibold text-accent hover:underline" href={contactUrl("Start List Maker")}>
            {CONTACT_EMAIL}
          </a>
          . Please don't attach a real export with athletes' details; describe the problem or send a made-up example.
        </p>
        <p className="text-xs text-muted">Version {APP_VERSION}</p>
      </Section>
    </Modal>
  );
}
