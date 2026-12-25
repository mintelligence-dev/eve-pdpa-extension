# @mintelligence/eve-pdpa-cli

Renamed from `@eve-pdpa-extension/cli`: M Intelligence publishes its open-source packages under the `@mintelligence` npm scope. The first release under the new name is 0.3.0, the same code as `@eve-pdpa-extension/cli` 0.3.0. The old package stays on npm, deprecated, with a pointer to the new name.

## 0.4.0-rc.0

A pre-release on the `next` tag, to check publishing under the `@mintelligence` name before 0.4.0. `npm install` still gives 0.3.0; `npm install @mintelligence/eve-pdpa-cli@next` gives this one.

- `scan --policy` with a `negated` or `hypothetical` rule counts a denial it acts on as a finding, not also below the threshold. Through core: audit events are `schemaVersion: "2.2"`.

- `scan` reports health data, religion, ethnicity, disability and criminal records (`HEALTH`, `RELIGION`, `ETHNICITY`, `DISABILITY`, `CRIMINAL_RECORD`, PDPA section 26) too: the CLI passes core's word lists for all five. The default policy's hash changes with it, and `policy validate` lists all five.

## 0.3.0

- Reports PromptPay IDs, postal addresses and person names, through core 0.3.0. `--policy` and `policy validate` know `PROMPTPAY`, `ADDRESS` and `PERSON_NAME`; a policy that does not name them redacts them (`onUnmapped`).
- `--html` prints the report as one self-contained page: no personal data, no script, image or link, a content-security policy that forbids loading anything, and every string from your file escaped. Cannot be combined with `--json`.

## 0.2.0

- Reports license plates, dates of birth and passport numbers, through core 0.2.0. `--policy` and `policy validate` know the three new types; a policy written for 0.1 that does not name them redacts them (`onUnmapped`).
- Licensed under MIT instead of Apache-2.0, as the other M Intelligence open-source projects are. Versions already published stay under Apache-2.0. The package no longer ships a `NOTICE` file.

## 0.1.0

First release.

- `eve-pdpa scan <file>` reports what personal data a file holds — counts per entity type, line numbers and message ids. The report never contains a value, a masked value, or the text around one — and an id that is itself personal data, such as a phone number or a LINE userId, is left out and shown as `(id hidden: PHONE)`.
- Reads JSONL, CSV and TSV. CSV columns are found by header name; quoted fields may span lines; a row with the wrong number of fields is reported and skipped.
- Reads LINE Official Account chat exports one CSV at a time, recognised by their first lines. Messages are counted by customer and shop, and customer names — in the file name and the sender column — are left out of the report. Each message is read with the other side's last message as `context`, so a reply that is only a number counts as what the question asked for.
- `--policy` shows what a policy would do with each value, how many messages it would block, and what its allowlist lets through.
- Reports values a detector found but the policy's `minConfidence` dropped.
- `--encoding` for files that are not UTF-8, such as CSV saved by Thai Excel (windows-874). A file in the wrong encoding stops the scan instead of being read with its Thai words lost.
- `--json` for a machine-readable report.
- `eve-pdpa policy validate <file>` checks a policy the way an app loads it and says what it does with each entity type. Allowlist entries are counted, never shown.
- Exit codes for scripts and CI: `0` nothing found · `1` found · `2` could not run · `3` nothing found but some lines could not be read.
- Node.js 18.18 or later.
