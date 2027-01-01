import type { ReactNode } from "react";
import { APP_VERSION, CONTACT_EMAIL, contactUrl } from "~/app-info";
import { Modal } from "~/components/modal";
import { SampleDownloads } from "~/components/sample-downloads";
import { rich, t } from "~/i18n";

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
    <Modal open={open} onClose={onClose} title={t("help.title")}>
      <Section title={t("help.how")}>
        <ol className="list-decimal space-y-1 pl-5">
          <li>{rich("help.how.upload")}</li>
          <li>{rich("help.how.list")}</li>
          <li>{rich("help.how.athletes")}</li>
          <li>{rich("help.how.columns")}</li>
          <li>{rich("help.how.print")}</li>
        </ol>
      </Section>

      <Section title={t("help.export")}>
        <p>{rich("help.export.forms")}</p>
        <p>{rich("help.export.sheets")}</p>
      </Section>

      <Section title={t("help.needs")}>
        <p>{t("help.needs.rows")}</p>
        <p>{t("help.needs.columns")}</p>
        <p>
          {t("help.needs.templates")} <SampleDownloads />
        </p>
      </Section>

      <Section title={t("help.crew")}>
        <p>{rich("help.crew.names")}</p>
        <p>{rich("help.crew.lanes")}</p>
      </Section>

      <Section title={t("help.results")}>
        <p>{t("help.results.upload")}</p>
        <p>{t("help.results.print")}</p>
      </Section>

      <Section title={t("help.save")}>
        <p>{rich("help.save.keep")}</p>
        <p>{t("help.save.clear")}</p>
      </Section>

      <Section title={t("help.privacy")}>
        <p>{t("help.privacy.text")}</p>
      </Section>

      <Section title={t("help.contact")}>
        <p>
          {rich("help.contact.email", {
            email: CONTACT_EMAIL,
            link: (text) => (
              <a className="font-semibold text-accent hover:underline" href={contactUrl("Start List Maker")}>
                {text}
              </a>
            ),
          })}
        </p>
        <p className="text-xs text-muted">{t("common.version", { version: APP_VERSION })}</p>
      </Section>
    </Modal>
  );
}
