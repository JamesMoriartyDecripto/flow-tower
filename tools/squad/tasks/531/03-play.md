# 531 03: Replay plays the selection and stops at its end

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; new files under 300 lines, others under 400. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/app/trace/useReplay.ts, src/app/trace/replay.ts, src/app/trace/clip.ts, src/app/trace/store.ts (clipIds, clipSpans, openEvent, from), src/app/trace/BarControls.tsx, tests/trace-replay.test.ts. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every tests/trace-*.test.ts and on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#531): the replay still runs over the whole visible range.

1. useReplay.ts: each tick uses clipSpans(state), replayMs(clipIds(state).length) and `from`; it stops when the head reaches the end of the last span. Put one tick in an exported pure function `tickOf(state, elapsedMs, speed)` that returns `{ head, playing }`, and use it.
2. With reduced motion: when the clip has events, it steps through them in order of time with openEvent(id, true) and stops after the last; with none it steps as now, with keepClip.
3. The voice and the keyboard start a replay with setState({ playing: true }) already: nothing to change there.
4. BarControls.tsx: the button reads `Pause` as now while playing, else `Replay event` for one event, `Replay <n> events` for more, `Replay phase` when a phase is open, else `Replay`. Put the text in replay.ts as `replayLabel(count, phase)`.
5. Tests of tickOf: one event of a job that goes on ends at its own end with playing false; two events apart never give a head between them; pressing Replay again after the end starts over; a chosen start inside the event is respected. And replayLabel in its four forms.

Files: src/app/trace/useReplay.ts, src/app/trace/replay.ts, src/app/trace/BarControls.tsx, tests/trace-replay.test.ts, e2e/trace.spec.ts (optional)
