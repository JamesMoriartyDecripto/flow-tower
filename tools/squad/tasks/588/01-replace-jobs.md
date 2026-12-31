# 588 01: the trace store replaces whole jobs

Rules: English only; edit only the files named below; no new comment but a doc comment on the new method; never rewrite or empty an existing test file, append new cases.
Read tools/squad/trace-store.mjs, tests/squad-trace-store.test.ts.
Reuse: `startRunStmt`, `endRunStmt`, `addEventStmt`, `putText`, `redactAll` in tools/squad/trace-store.mjs; `openStore` and the helpers `tempPath`, `countTexts` in the test.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#588): other systems will load their jobs in the store and load them again when they grow. Today `startRun` and `addEvent` fail on an id that exists, so each system deletes the rows by itself with its own SQL.

1. In the object `storeOf` returns, add `replaceJobs(jobs)`. `jobs` is a list of `{ source, project, tower, job, runs, events }`. A run has the fields of `startRun` and of `endRun` together, without the four of its job; an event has the fields of `addEvent`, without them.
   In ONE transaction (`BEGIN IMMEDIATE`, `COMMIT`, `ROLLBACK` and rethrow): for every job delete the rows of `events` and `runs` with the same source, project and job (`IS ?`, as `runsStmt` does; the job through `asText`), then insert its runs and its events. The four fields of the job win over any the run or the event carries.
2. `addEvent` opens its own transaction, which cannot nest: extract the part between BEGIN and COMMIT in one function that both use. `addEvent` keeps its behaviour. `startRun` and `endRun` are called as they are, through functions shared with the returned object.
3. Append to tests/squad-trace-store.test.ts a `describe('replaceJobs (#588)')`:
   - a job with one run and two events is stored: the run has its start and its end fields, the events their texts;
   - called again with the same ids and one more event: the rows are the new ones, none twice;
   - a run and an event of another job, of another project and of another source stay;
   - `project: null` replaces only the rows without a project;
   - a list whose second job has two runs with the same id throws, and the store still holds what it held before the call;
   - a text of an event with SECRET is stored without it.

Files: tools/squad/trace-store.mjs, tests/squad-trace-store.test.ts
