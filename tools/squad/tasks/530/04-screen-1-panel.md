# 530 04, part 1: the job list and the empty panel

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; new files under 300 lines. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/app/trace/{TraceSpace,EmptyTrace,BarControls}.tsx, src/app/trace/{scope,store,words}.ts, tests/trace-screen.test.ts. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on the test files named below and on every tests/trace-*.test.ts and tests/voice-trace-*.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#530): Trace and Analysis show the jobs of the open tower only. The code is already in the working tree, almost complete: keep it and change these points.

1. TraceSpace.tsx: the empty panel shows when there is no job in the store and status is not `loading`. The store closes a job when the tower changes, so nothing else decides it: remove ownJob from scope.ts, its use and its test.
2. EmptyTrace.tsx: when this tower has jobs only in another project, the panel says so instead of leaving no way to them. After the title: a paragraph `Recorded in other projects:` and one button for each job of `others`, with jobLabel as its text, that calls open(job). emptyTraceText gets the number of others: with some, the title is `Nothing recorded for <tower> in this project yet`.
3. BarControls.tsx: the first optgroup shows only when `own` has a job. The select shows when there is more than one entry, as now.
4. store.ts, refresh: when the request fails, `repos` keeps its last value, so a lost answer does not close the open job.
5. Tests in tests/trace-screen.test.ts: the text with and without others, and that a failed refresh keeps repos (in tests/trace-store.test.ts).

Files: src/app/trace/TraceSpace.tsx, src/app/trace/EmptyTrace.tsx+, src/app/trace/BarControls.tsx, src/app/trace/Details.tsx, src/app/trace/scope.ts, src/app/trace/store.ts, src/app/trace/words.ts, tests/trace-screen.test.ts+, tests/trace-store.test.ts, src/app/trace/trace.css (optional)
