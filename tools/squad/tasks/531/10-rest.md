# 531 10: at rest is not the same as at the end

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/app/trace/replay.ts, src/app/trace/useReplay.ts, src/app/trace/keys.ts lines 40-65, src/app/trace/Playhead.tsx, src/app/trace/towerModel.ts lines 50-70, src/app/trace/TimeTower.tsx lines 170-200, src/app/trace/BarControls.tsx lines 15-45, in src/app/trace/store.ts viewDefaults and every line with `head`, in src/app/trace/store.ts clipIds, clipSpans and setHead, and in tests/trace-replay.test.ts, tests/trace-store.test.ts and tests/trace-tabs.test.ts the lines with `head`. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every tests/trace-*.test.ts and tests/voice-trace-*.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#531): head 1 means both "no replay" and "the end of the axis". A replay that ends with the job leaves head at 1, so the line jumps back to the start and the tower lights everything, not only what was selected.

1. store.ts: `head?: number`, undefined at rest. Every place that sets 1 to mean rest sets undefined: viewDefaults, showPhase, pick, clearHead, and `back` in keys.ts. openEvent keeps undefined when it is undefined.
2. replay.ts: `lineAt(head, spans, from)` returns head when it is defined, 1 included, else from, else the first start. headAfter and entryOf accept an undefined head and enter at `from` or at the first span.
3. TimeTower.tsx: the clip applies when head is defined; passedCount gets `head ?? 1`. Playhead.tsx: idle when head and from are undefined. BarControls.tsx: atEnd is `head === undefined || head === 1`.
4. store.ts, setHead: a span holds the line when `at >= a && at < b`, as in replay.ts, so a line on the very end of an event leaves the selection.
5. store.ts, clipIds: when none of the selected events has a part inside the visible range it returns [], so the button says `Replay` and the range plays. Keep the present choice (pinned, open event, picked) in a private function `selectedIds`, and let clipSpans and clipIds share it.
6. Tests: a picked event out of the range gives clipIds [] and the range as span; setHead on the end of the open event pins []. A replay of the last event of a job ends with head 1, the line at the end of the event and playing false; a press after that starts it over; a replay of the whole job leaves the line at its end; Esc puts it back. Change the present tests that expect 1 at rest.

Files: src/app/trace/store.ts, src/app/trace/keys.ts, src/app/trace/replay.ts, src/app/trace/TimeTower.tsx, src/app/trace/Playhead.tsx, src/app/trace/BarControls.tsx, tests/trace-replay.test.ts, tests/trace-store.test.ts, tests/trace-tabs.test.ts, src/app/trace/useReplay.ts (optional), src/app/trace/towerModel.ts (optional), tests/trace-tower.test.ts (optional), tests/trace-keys.test.ts (optional)
