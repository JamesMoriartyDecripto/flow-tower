# 525-audit 09c: fields nothing reads

Rules: English only; edit only the files named below; TypeScript strict; no new comment; no lint or type suppression. Behaviour does not change.
Read src/core/{trace,trace-job,trace-run,trace-file}.ts, tests/trace-{job,run,file}.test.ts. Everything you need to know is below: do not search the repository, edit at once, and let `run typecheck` list what is left.
Verify: `run typecheck`, `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): no control and no screen reaches this code. The lead has checked every reader: remove it.

1. trace-job.ts: delete sameFile, laterOf, withLater and withLaterRuns. trace.ts and trace-file.ts: delete laterEvent of a finding, parentId of a TraceRun (the row type keeps its column), untimed of a TraceStep, url of a TraceJob (the url of an event stays). trace-run.ts: stop setting parentId and untimed.
2. A file written with those fields still opens: zod drops unknown keys. Add that test. Drop the assertions on what is gone; test objects that carry `untimed` lose it.

Files: src/core/trace.ts, src/core/trace-job.ts, src/core/trace-run.ts, src/core/trace-file.ts, tests/trace-job.test.ts, tests/trace-run.test.ts, tests/trace-file.test.ts, tests/trace-stats.test.ts (optional), tests/trace-view.test.ts (optional), tests/trace-selectors.test.ts (optional), tests/trace-tower.test.ts (optional), tests/trace-work.test.ts (optional), tests/trace-cost.test.ts (optional), tests/trace-charts.test.ts (optional), tests/trace-words.test.ts (optional), tests/trace-store.test.ts (optional), e2e/trace-data.ts (optional)
