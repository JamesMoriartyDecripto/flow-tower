# 525-view 05c: a job's title, and a job with runs alone

Rules: English only; edit only the files named below; TypeScript strict, plain functions; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines.
Read src/core/trace-job.ts (titleOf), src/server/{traces,trace-db}.ts, tests/trace-job.test.ts, tests/traces-route.test.ts.
Verify: `run typecheck`, `run test` on tests/trace-job.test.ts and tests/traces-route.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

1. titleOf: without an issue row, the title is the name of the first commit row, with an ending like `, step 02-b-route (#525)` cut off. Today a commit with that ending is skipped, so a job made only of steps has no title. Test both kinds of commit name.
2. The route answers 404 only when a job has neither runs nor events; today a job with runs alone is 404. And openTraces closes the database when a pragma throws, as when the file is not a database: the error still reaches the caller. Test both through the route (a file of plain text answers 500).

Files: src/core/trace-job.ts, src/server/traces.ts, src/server/trace-db.ts, tests/trace-job.test.ts, tests/traces-route.test.ts
