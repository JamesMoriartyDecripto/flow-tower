# 532 05: a line opens its call

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; new files under 300 lines, others under 400. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/app/trace/ReplayFeed.tsx, src/app/trace/EventDetails.tsx, src/app/trace/RawText.tsx, src/app/trace/RawEvent.tsx, src/app/trace/store.ts (openEvent, setHead, pinned), src/app/trace/keys.ts lines 44-90, tests/trace-store.test.ts lines 1-40. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every tests/trace-*.test.ts and on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#532): an error in the feed must lead to what was asked and what came back.

1. store.ts: the view gets `call?: number`, the index in run.steps of the call on show. New `openCall(event, call, share)`: stops the replay, setHead(share), openEvent(event, true), then sets `call` (undefined for a line without a step). Every other openEvent, pick, showPhase, showWhole and Esc clears it; Esc clears `call` first, then the event.
2. ReplayFeed.tsx: a click on a line calls openCall with the axis share of its time.
3. EventDetails.tsx: when `call` is set, the first section is `This call`: name, target, clock, how long it took, `Failed` when it did, then RawText for its input and its output, opened. When it has neither: `The texts of this call were not kept.`
4. keys.ts, `back`: with no event, phase, filter or pick to leave, Esc ends a replay of the whole range and puts a dragged start back (playing false, head and from undefined) before it does anything else.
5. Tests in tests/trace-store.test.ts: openCall stops the replay, moves the line and keeps the clip; opening another event clears the call; Esc in its order, the new step included.

Files: src/app/trace/store.ts, src/app/trace/ReplayFeed.tsx, src/app/trace/EventDetails.tsx, src/app/trace/keys.ts, tests/trace-store.test.ts
