# 532 09: a stop at an error keeps the selection and moves on

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression. Every new test must fail without the change. Every file under Files must change: do not finish before all points are done.
Read src/app/trace/useReplay.ts lines 1-50, src/app/trace/replay.ts, src/app/trace/feedModel.ts (nextError), src/app/trace/clip.ts (MIN_SPAN), in src/app/trace/store.ts clipIds, clipSpans, openEvent, openCall and setHead, in tests/trace-replay.test.ts the tests about stopping at errors. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every tests/trace-*.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#532): a run that fails has its error at its very end. There setHead finds the line outside the selection and drops it, so a replay of that one event goes on over the whole range. And setHead keeps the line 0.1% before the end of the range, so an error in that last part is found again at every press and the replay never gets past it.

1. store.ts, openCall: the selection of before the click stays, whatever the share: pinned is what clipIds gave before setHead.
2. useReplay.ts, advanceReplay: the time before the tick is that of lineAt(head, clipSpans, from), not range[0]. An error is skipped when it is the one already open (same event, and same step as `call`) and its share is at most MIN_SPAN after the head.
3. Tests in tests/trace-replay.test.ts: an event that fails, opened and replayed with the toggle on, stops at its end with clipIds still that event; an error on the last instant of the job stops the replay once, and the next press ends the replay; from a chosen start, an error before it does not stop the replay.

Files: src/app/trace/store.ts, src/app/trace/useReplay.ts, tests/trace-replay.test.ts
