# 525-view 02a: a read-only reader of the records

Rules: English only; edit only the files named below; TypeScript strict, plain functions; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines.
Read src/core/trace.ts (the row types), `importSqlite` in src/server/history/db.ts, SCHEMA in tools/squad/trace-store.mjs.
Verify: `run typecheck`, `run test` on tests/trace-db.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

1. New src/server/trace-db.ts exports `openTraces(path)`: resolves to a reader, or undefined when the file is missing, node:sqlite is missing, or its user_version is not 1. Opens read-only, sets busy_timeout 250, never creates or changes a file, and is closed by `close()`. The reader has
   - `jobs()`: one row per source, project and job: `{ source, project, job, start, end, runs, cost, failed }` (failed: runs with an outcome other than finish), from runs and events together, latest end first, at most 500;
   - `rows({ source, project, job })`: the run and event rows of one job as TraceRunRow[] and TraceEventRow[], texts only as hash and length;
   - `text(hash)`: a body or undefined.
2. tests/trace-db.test.ts: seed with openStore of tools/squad/trace-store.mjs in a temp folder. The list and its sums, one job's rows, a text, a job with only events, a missing file (undefined, and no file created), a newer user_version (undefined).

Files: src/server/trace-db.ts+, tests/trace-db.test.ts+
