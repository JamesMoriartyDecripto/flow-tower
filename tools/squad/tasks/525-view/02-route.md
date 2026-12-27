# 525-view 02: a local route reads the records

Rules: English only; edit only the files named below; TypeScript strict, plain functions; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines.
Read src/core/trace.ts, src/core/trace-job.ts, src/server/pdf.ts (the shape of a handler and its refusals), `importSqlite` in src/server/history/db.ts, the /api/pdf and /api/version lines of src/server/plugin.ts, tests/pdf-route.test.ts or the closest route test, tools/squad/trace-store.mjs.
Verify: `run typecheck`, `run test` on tests/traces-route.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): Trace and Analysis read runs.db, which holds prompts and code. Only a person on this machine may read it.

1. New src/server/trace-db.ts exports `openTraces(path)`: resolves to a reader, or undefined when the file is missing, node:sqlite is missing, or its user_version is not 1. Opens read-only, sets busy_timeout 250, never creates or changes a file, and is closed by `close()`. The reader has
   - `jobs()`: one row per source, project and job: `{ source, project, job, start, end, runs, cost, failed }` (failed: runs with an outcome other than finish), from runs and events together, latest end first, at most 500;
   - `rows({ source, project, job })`: the run and event rows of one job as TraceRunRow[] and TraceEventRow[], texts only as hash and length;
   - `text(hash)`: a body or undefined.
2. New src/server/traces.ts exports `tracesHandler({ path, remote })` for the mount /api/traces: GET `/` answers `{ jobs }` (an empty list when openTraces gives undefined); GET `/job?source=&project=&job=` answers the TraceJob of buildJob, 404 when it has no events, project and job left out meaning null; GET `/text?hash=` answers text/plain; charset=utf-8, 400 unless the hash is 64 hex digits, 404 when it is gone. Refusals in this order, as /api/pdf does: another site 403, remote 403, not GET 405. Every answer has Cache-Control no-store and X-Content-Type-Options nosniff. A database error answers 500 `{ error: 'the records cannot be read' }` with nothing of the error in it.
3. src/server/plugin.ts mounts it with `remote` as /api/pdf does. The path is runs.db in the user folder, or beside SQUAD_LEDGER when that is set and not empty, as tracePath in tools/squad/trace.mjs does.
4. tests/traces-route.test.ts: seed a database with openStore of tools/squad/trace-store.mjs in a temp folder. Cover: the list and its sums, one job, a text, each refusal, a missing file (empty list, and no file created), a newer user_version (empty list), a bad hash.

Files: src/server/trace-db.ts+, src/server/traces.ts+, src/server/plugin.ts, tests/traces-route.test.ts+
