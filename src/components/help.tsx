import type { ReactNode } from "react";
import { APP_VERSION, CONTACT_EMAIL, contactUrl } from "~/app-info";
import { Modal } from "~/components/modal";
import { SampleDownloads } from "~/components/sample-downloads";

/**
 * The how-to; opened from the header on any tab, or from "How it works" on
 * the home page. Kept to what the screens don't say themselves: labels and
 * tooltips cover single controls.
 */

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
            <strong>Upload</strong> your Google Forms export. If the name, discipline or AP column isn't found, you're asked
            which one it is.
          </li>
          <li>
            <strong>Start list:</strong> set the first OT, spacing and breaks. Drag a row to move it, click an AP to change it,
            and use ⋯ (the arrows on a phone) to add a break or remove a start. Undo takes back most changes.
          </li>
          <li>
            <strong>Athletes:</strong> fix or add athletes. Red cells keep a start off the list; amber cells are only warnings.
          </li>
          <li>
            <strong>Columns</strong> (above the list): change which column holds what. Your edits to athletes are kept.
          </li>
          <li>
            <strong>Print & export:</strong> pick a sheet, add logos, then print it or download CSV or Excel.
          </li>
        </ol>
      </Section>

      <Section title="Getting your Google Forms export">
        <p>
          <strong>Google Forms:</strong> Responses → ⋮ → Download responses (.csv).
        </p>
        <p>
          <strong>Google Sheets:</strong> select everything (Ctrl/⌘ + A), copy, then use “Paste from Sheets” on the home page.
        </p>
      </Section>

      <Section title="What your file needs">
        <p>
          One row per athlete, with a name, discipline and AP. Gender, country, dive time, PB, email and emergency contact are
          optional.
        </p>
        <p>
          Columns are matched by their titles, such as “Start 1 - Discipline” or “Discipline | Day 1”. If one is wrong, change it
          under Columns.
        </p>
        <p>
          Templates: <SampleDownloads />
        </p>
      </Section>

      <Section title="Judge and safety sheets">
        <p>
          <strong>Set judge & safety names</strong> adds names to many starts at once. Names stay with the time and zone, not the
          diver.
        </p>
        <p>
          To print other lane numbers, change <strong>First dynamic lane</strong> or <strong>First STA zone</strong> under More
          settings.
        </p>
      </Section>

      <Section title="After the competition: results">
        <p>
          On Print & export, download the Results sheet, fill in RP, Result (the card), Remark and Points, then upload it there or
          on the home page. Any CSV or Excel file works if it has one row per dive and columns named Diver Name, Discipline and RP.
        </p>
        <p>
          Results print in the file's order, exactly as written. Points and rankings aren't calculated, and contact details are left
          off.
        </p>
      </Section>

      <Section title="Saving your work">
        <p>
          Your work is cleared when you close the tab, except your logos. To keep it, check “Remember on this device” in the header
          menu, or use <strong>Save project</strong> and open the file later with “Open a project”.
        </p>
        <p>“Clear all data” removes everything from this device, logos included.</p>
      </Section>

      <Section title="Privacy">
        <p>
          Files are read and start lists are built on your device. Your start lists and athletes' details are never uploaded, stored
          on a server or shared. The site may keep basic visit data, such as pages loaded and browser type, to keep it running and
          secure.
        </p>
      </Section>

      <Section title="Questions and feedback">
        <p>
          Email{" "}
          <a className="font-semibold text-accent hover:underline" href={contactUrl("Start List Maker")}>
            {CONTACT_EMAIL}
          </a>
          . Please don't attach athletes' real details.
        </p>
        <p className="text-xs text-muted">Version {APP_VERSION}</p>
      </Section>
    </Modal>
  );
}
