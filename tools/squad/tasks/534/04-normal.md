# 534 04: is this normal?

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; new files under 300 lines, others under 400. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/server/trace-db.ts lines 14-30 (TraceJobSummary), src/app/trace/scope.ts, src/app/trace/time.ts (duration, usd), src/app/trace/words.ts, tests/trace-scope.test.ts lines 1-40. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every tests/trace-*.test.ts and on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#534): a cost or a time says nothing alone: a person needs the usual value of the jobs of the same tower.

1. New src/app/trace/normal.ts. `compare(job, jobs)`: `job` is a TraceJobSummary, `jobs` the list. The earlier jobs are those of the same tower (same name, case ignored) and source that have runs, ended, and started before this one. Fewer than 3: `{ earlier: <n>, rows: [] }`. Else one row for each figure: start to end, cost, runs, runs that did not finish as a share: `{ name, now, usual, ratio, word }`, `usual` the median of the earlier jobs with a known value, texts already formatted, `word` one of `as usual` (ratio from 0.67 to 1.5), `less than usual`, `more than usual`. A figure unknown now, or known in fewer than 3 earlier jobs, is left out. When usual is 0, ratio is undefined and the word is `as usual` for 0, else `more than usual`.
2. `summaryOf(job, jobs)`: the listed summary that is this TraceJob (source, project and job equal), undefined for a file: a file is not compared.
3. Tests in tests/trace-normal.test.ts: 2 and 3 earlier jobs, an even and an odd median, a later job left out, another tower left out, unknown costs, a usual value of 0.

Files: src/app/trace/normal.ts+, tests/trace-normal.test.ts+
