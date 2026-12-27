# 525-view 02b: a local route reads the records

Rules: English only; edit only the files named below; TypeScript strict, plain functions; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines.
Read src/server/trace-db.ts, `buildJob` in src/core/trace-job.ts, src/server/pdf.ts (the shape of a handler and its refusals), the /api/pdf lines of src/server/plugin.ts, tracePath in tools/squad/trace.mjs, the closest route test in tests.
Verify: `run typecheck`, `run test` on tests/traces-route.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): Trace and Analysis read runs.db, which holds prompts and code. Only a person on this machine may read it.

1. New src/server/traces.ts exports `tracesHandler({ path, remote })` for the mount /api/traces: GET `/` answers `{ jobs }` (an empty list when openTraces gives undefined); GET `/job?source=&project=&job=` answers the TraceJob of buildJob, 404 when it has no events, project and job left out meaning null; GET `/text?hash=` answers text/plain; charset=utf-8, 400 unless the hash is 64 hex digits, 404 when it is gone. Refusals in this order, as /api/pdf does: another site 403, remote 403, not GET 405. Every answer has Cache-Control no-store and X-Content-Type-Options nosniff. A database error answers 500 `{ error: 'the records cannot be read' }` with nothing of the error in it.
2. src/server/plugin.ts mounts it with `remote` as /api/pdf does. The path is runs.db in the user folder, or beside SQUAD_LEDGER when that is set and not empty, as tracePath in tools/squad/trace.mjs does.
3. tests/traces-route.test.ts: the list, one job, a text, each refusal, a missing file (empty list), a bad hash, a job that does not exist.

Files: src/server/traces.ts+, src/server/plugin.ts, tests/traces-route.test.ts+
