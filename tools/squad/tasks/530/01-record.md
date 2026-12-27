# 530 01: the records name their tower

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; new files under 300 lines. Every new test must fail without the change.
Read tools/squad/trace-store.mjs, tools/squad/trace.mjs, tools/squad/run.mjs lines 145-165 and 290-300, tests/squad-trace-store.test.ts, tests/squad-trace-run.test.ts. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#530): a record says which node did the work, but not of which tower, so the viewer cannot tell one system's jobs from another's.

1. trace-store.mjs: SCHEMA_VERSION 2. `runs` and `events` get a `tower TEXT` column, written by startRun and by the event insert. A file of version 1 is moved to version 2 in one transaction when it is opened: ALTER TABLE for both, then `UPDATE … SET tower = 'Dev Squad' WHERE source = 'dev-squad'`. A new file starts at 2 with the column. Opening twice, or two processes at once, does the move once.
2. trace.mjs: openTrace takes `tower` with project, job and phase, and puts it on every row. The `add` command takes `--tower`, default the `tower` of the project's config (loadConfig). run.mjs passes the name it already gives to ev.sh: SQUAD_TOWER, else config.tower. The importer of old logs, if it writes rows through the store, passes 'Dev Squad'.
3. Tests: a version 1 file made in the test keeps its rows and gets the name on dev-squad rows and null on another source's; opening it again changes nothing; a run row and an event row carry the tower; a SQUAD_TOWER of another name is the one stored.

Files: tools/squad/trace-store.mjs, tools/squad/trace.mjs, tools/squad/run.mjs, tests/squad-trace-store.test.ts, tests/squad-trace-run.test.ts, tests/squad-trace-steps.test.ts (optional), tests/squad-trace.test.ts (optional), tools/squad/steps.sh (optional), tools/squad/gate.mjs (optional), tools/squad/decide.mjs (optional)
