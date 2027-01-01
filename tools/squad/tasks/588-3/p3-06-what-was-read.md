# 588 p3-06: the command says what it read and what it left out

Rules: English only; edit only the files named below; TypeScript strict; plain functions over classes; a comment only on an export, never on a private function; append to the existing test files, change an assertion only where an item below changes its text; invented names in the tests.
Read src/cli/analysis.ts, src/server/trace-db.ts, src/server/traces.ts (its call of `jobs()` stays as it is), tests/analysis-cli.test.ts, tests/trace-db.test.ts.
Reuse: `openTraces`, `countOf`, `fail`.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#588): the store gives its 500 most recent jobs of every tower before the command picks those of one tower, so an older tower can look as if it had none. A store that this version cannot read gives the same answer as no store. An agent that reads the JSON is not told that older jobs were left out.

1. src/server/trace-db.ts: `jobs(limit?: number)`: without an argument the 500 of today; `Infinity` reads them all (a bound parameter; SQLite takes -1 for no limit). src/cli/analysis.ts reads them all, then picks the tower.
2. src/cli/analysis.ts: when `runs.db` exists and `openTraces` gives no reader, exit 1 with `the recorded jobs cannot be read: they need Node 22.13 or later, and a store of this version (recording once updates it)`. No file: the message of today.
3. Each source in the JSON has `read` (the jobs in the figures) and `older` (the jobs of that source and tower left out by `--last`). In the text the line `Only the last <n> jobs were read…` becomes, for every source with `older` above 0, with or without `--since`, a line after the one with the dates: `<older> older jobs not read: --last takes up to 500` (`1 older job not read: …`).
4. The line `Since …` ends with `, <n> across it` when `across` is above 0.
5. `--since` with a date and a time checks the day on the calendar too: `2026-02-31T00:00` is refused; a text that does not start with `YYYY-MM-DD` (`1`) is refused. The message of today becomes `--since takes a date such as 2026-12-18 or 2026-12-18T15:30, not "<text>"`.
6. Tests: 501 jobs of another tower, newer than one of this tower (small rows, one `replaceJobs` call); a store with `user_version` 1; `older` in text and JSON; a job across the date; the dates of item 5; `jobs()` without an argument still stops at 500.

Files: src/cli/analysis.ts, src/server/trace-db.ts, tests/analysis-cli.test.ts, tests/trace-db.test.ts
