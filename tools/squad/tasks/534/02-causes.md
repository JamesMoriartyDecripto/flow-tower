# 534 02: what went well, what went wrong

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; new files under 300 lines, others under 400. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/app/trace/judge.ts, src/app/trace/stats.ts, src/app/trace/words.ts, src/app/trace/time.ts (duration, usd), tests/trace-judge.test.ts lines 1-40. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every tests/trace-*.test.ts and on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#534): the page lists every problem alone and counts a dropped objection, which is a false alarm of the reviewer, as a fault of the work.

1. New src/app/trace/causes.ts. `interface Point { text: string; events: TraceEvent[]; cost?: number }`. `wrong(events)`, the worst first by cost then by count, one point for each cause that has at least one event:
   - runs that did not finish, grouped by agent and outcome: `<agent>: <n> of <all runs of that agent> runs did not finish (<outcome in words>), $<their cost>.` Words: truncated-answer `the answer was cut at its limit`, step-cap `stopped at the step limit`, no-verdict `gave no verdict`, empty-answer `gave an empty answer`, interrupted `interrupted`, crash `crashed`; any other outcome as it is.
   - checks of kind `check` that failed: how many of how many, and `passed later` when a later one is ok.
   - other failed script events, by kind, except `gate`.
   - runs whose own last check failed (checkFate failing).
   - high objections that are fixed, postponed or have no outcome: `<n> serious objections were right or are still open.` Dropped ones never count here.
   - false alarms: when at least 5 objections have an outcome and more than half of an agent's were dropped: `<agent>: <n> of its <m> objections were dropped as wrong.`
2. `well(events)`: checks all ok (at least one); all the runs finished (at least two); every review that ended approve in its last word; objections that led to a fix, `<n> objections led to a fix.`; no serious objection that was right, when there are reviews and outcomes.
3. No text says `finding`; numbers use countOf, costs use usd. A list may be empty: the caller says so.
4. Tests in tests/trace-causes.test.ts: each point, that a dropped high objection is not in wrong, the order, a job with no reviews.

Files: src/app/trace/causes.ts+, tests/trace-causes.test.ts+
