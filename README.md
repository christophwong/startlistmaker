# [Start List Maker](https://www.startlistmaker.online)

**Freediving start lists in minutes, straight from your Google Forms export.**

Start List Maker turns competition registrations into a printable start list for AIDA world apnea competitions, with official tops (OT), warm-up and check-in times, lanes or zones, and breaks. It runs entirely in your browser: there's no account to create, and start lists and athlete data are never uploaded, stored on a server or shared. Your work stays in the current tab unless you turn on **Remember on this device**; only your logos are always remembered on your device, for the next list.

## Features

- **Pool** (STA, DYN, DYNB, DNF) with lanes, or **depth** (CWT, CWTB, CNF, FIM) with zones.
- Reads a Google Forms CSV, an Excel file or pasted cells, and handles two-day forms and resubmissions.
- Fixed or dive-time-based spacing, with sorting and drag-to-reorder. Times recalculate as you go.
- Print or save as PDF, or download CSV or Excel, with logos. Save the project to a file to reopen later.
- Judge and results sheets from the same list: forms with blank RP, card, remarks and points columns for judges to fill in on the day.
- After the event, upload the filled-in results (CSV or Excel) and print them on the same sheet as the start list, logos included.
- A landscape safety schedule with the safety divers, deck and warm-up crew and judges per zone and OT, entered by selecting starts and applying names to all of them at once.

## How to use it

In Google Forms, open **Responses → ⋮ → Download responses (.csv)**, or copy the cells from the linked Google Sheet. Upload or paste them on the home page and your start list is ready in seconds. Move athletes around, add breaks and adjust start times, then add your logos and print it, or save it as PDF, CSV or Excel. To see a finished start list with made-up athletes, open **Depth demo** or **Pool demo**.

**Required per start:** name (full, or first + last), discipline, AP.\
**Optional:** gender, country, personal best, announced dive time.

The column titles don't have to match exactly. Example files that also work as form templates are in [`src/samples/`](src/samples/).

## Questions and feedback

Email **help@startlistmaker.online**, or [open an issue](https://github.com/christophwong/startlistmaker/issues/new/choose). Please don't attach real form exports: athletes' details don't belong in a public issue. Security problems: see [SECURITY.md](SECURITY.md).

## Development

Requires Node 24 or later (see `.nvmrc`). Built with Vite, TypeScript, Tailwind CSS and React.

```sh
npm install
npm run dev          # local dev server
npm run typecheck    # TypeScript
npm test             # unit tests (Vitest)
npm run test:e2e     # end-to-end tests (Playwright; run `npx playwright install chromium` once first)
npm run build        # static site in dist/
```

Bundled samples are anonymized with `scripts/anonymize.mjs`. Never commit real sign-up exports.

## License

[MIT](LICENSE)
