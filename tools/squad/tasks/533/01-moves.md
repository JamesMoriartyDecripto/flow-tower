# 533 01: a gesture moves the range once per frame

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; files under 300 lines. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/app/trace/store.ts, tests/trace-store.test.ts lines 1-60. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every tests/trace-*.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#533): measured on a real job, each wheel event blocks the page for 23 ms in Trace and 49 ms in Analysis; a frame has 16. Every event redraws the lanes, the details, the controls and the charts at once. This step gives the store what the next ones use.

1. The view gets `settled: [number, number]` beside `range`: the range the slow panels will show. Every place in store.ts that sets `range` sets `settled` to the same value, viewDefaults included. No other file changes.
2. New `moveRange(a, b)` for gestures, with the clamp of setRange: it keeps the last range asked for, applies it to `range` once per requestAnimationFrame, and sets `settled` 120 ms after the last move.
3. New exported `rangeAsked()`: the range asked for last when a frame is waiting, else `range` of the state.
4. Any other change of `range` or of the job cancels the waiting frame and the waiting settle, so an old gesture never lands on a new job. Do it in one place: a store subscription, or a helper the setters share.
5. Tests in tests/trace-follow.test.ts with fake timers and a stubbed requestAnimationFrame: ten moves in one frame change `range` once, to the last; `settled` changes once, 120 ms after the last move; showPhase right after a move wins; opening another job right after a move wins; setRange sets both at once.

Files: src/app/trace/store.ts, tests/trace-follow.test.ts+, tests/trace-store.test.ts (optional), tests/trace-tabs.test.ts (optional), tests/voice-trace-tools.test.ts (optional)
