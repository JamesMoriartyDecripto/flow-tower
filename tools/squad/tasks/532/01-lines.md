# 532 01: the lines of the replay feed

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; new files under 300 lines, others under 400. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/core/trace.ts lines 1-82, src/app/trace/view.ts, src/app/trace/time.ts (exports only), src/app/live.ts (foldRepeats only), tests/trace-replay.test.ts lines 1-30. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every tests/trace-*.test.ts and on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#532): a replay does not say what is happening. This step is pure: which lines exist, and which are shown at a moment.

1. New src/app/trace/feedModel.ts, no React. `interface FeedLine { id: string; at: number; tone: 'run' | 'done' | 'error' | 'info'; who: string; what: string; event: string; step?: number; count: number }`. `at` is a time in ms, `event` the id of the TraceEvent, `step` the index in run.steps.
2. `feedLines(events)`: the lines of the given events, sorted by `at`, then event id, then step. A run gives a line at its start (tone run, what = title) and one at its end (done, or error with the outcome when it failed). A step of kind tool gives a line at its end (what = name and target; error when failed, else done). A step of kind call gives a line only when it failed. An event without a run gives one line at its end (error when failed, else info). A run with `rebuilt` true gives no step lines: its end line has ` · <n> calls, without their times`.
3. `linesUpTo(lines, t)`: how many lines have at <= t, by binary search. `feedAt(lines, t, filter, limit = 150)`: the newest `limit` lines up to t, newest first; filter 'all', 'calls' (lines with a step) or 'errors'; neighbours with the same event, what and tone fold into one with a count, keeping the newest. It walks back from the position and stops at the limit: it never copies or filters the whole list.
4. Tests in tests/trace-feed.test.ts with small jobs made in the test: order; a failed tool, run and check; the rebuilt run; folding; each filter; the limit; t before the first and after the last line. One test builds 50,000 lines and reads them through a Proxy that counts index reads: feedAt with 'all' reads fewer than 1,000.

Files: src/app/trace/feedModel.ts+, tests/trace-feed.test.ts+
