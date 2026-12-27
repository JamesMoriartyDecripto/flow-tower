# 532 06: stop at errors, and slower speeds

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; new files under 300 lines, others under 400. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/app/trace/useReplay.ts, src/app/trace/ReplayFeed.tsx, src/app/trace/store.ts (openCall), src/app/trace/feedModel.ts (nextError), src/app/trace/BarControls.tsx (the speed select), tests/trace-replay.test.ts. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every tests/trace-*.test.ts and on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#532): a replay runs past the errors, which are what a person looks for, and its slowest speed is too fast to read.

1. store.ts: `stopAtErrors: boolean`, false by default, kept when the job changes. ReplayFeed.tsx: the toggle `Stop at errors` beside the filters, with aria-pressed.
2. New src/app/trace/feedLinesOf.ts: `linesOf(state)`, the lines ReplayFeed shows, remembered by job, settled, hidden, picked, query and clip ids, so the panel and the replay share one list.
3. useReplay.ts: when it is on, a tick that crosses an error (nextError between the time before and the time after) calls openCall on that line in place of moving on. Pressing Replay again goes on from after it, not to the same error.
4. BarControls.tsx: the speeds gain 0.25 and 0.5, written ¼× and ½×.
5. Tests in tests/trace-replay.test.ts: a replay with the toggle on stops at the first error and has its event and call open; the next goes on to the second; with the toggle off it does not stop.

Files: src/app/trace/store.ts, src/app/trace/ReplayFeed.tsx, src/app/trace/feedLinesOf.ts+, src/app/trace/useReplay.ts, src/app/trace/BarControls.tsx, tests/trace-replay.test.ts
