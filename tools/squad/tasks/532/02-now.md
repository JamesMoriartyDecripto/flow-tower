# 532 02: who is working at a moment, and the next error

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; new files under 300 lines, others under 400. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/core/trace.ts lines 1-82, src/app/trace/feedModel.ts, tests/trace-feed.test.ts. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every tests/trace-*.test.ts and on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#532): the feed must also say who is working now, on which call, and find the errors.

1. feedModel.ts: `errorsUpTo(lines, t)`, the number of error lines up to t. `nextError(lines, after, to)`, the first error line with after < at <= to.
2. New src/app/trace/feedNow.ts: `runningAt(events, t)`: the runs with start <= t < end, by start, each `{ event, agent, model, now, calls, cost }`: now = the step with start <= t < end, else the last that ended before t, else undefined; calls and cost count only the steps of kind call that ended by t; cost is undefined when none of them has one. For a rebuilt run now, calls and cost are undefined.
3. Tests in tests/trace-feed.test.ts: nextError at its two borders; errorsUpTo before, between and after; two runs at the same time; calls and cost so far; a rebuilt run; nobody at work.

Files: src/app/trace/feedModel.ts, src/app/trace/feedNow.ts+, tests/trace-feed.test.ts
