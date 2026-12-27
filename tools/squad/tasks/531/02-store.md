# 531 02: the store knows what a replay will play

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; new files under 300 lines, others under 400. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/app/trace/store.ts, src/app/trace/clip.ts, src/app/trace/keys.ts lines 44-90, tests/trace-store.test.ts lines 1-60 and the tests that name `head`. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every tests/trace-*.test.ts and on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#531): opening an event puts the line at its END, so Replay shows what comes after it. And nothing says which events to play.

1. store.ts, the view gets two fields, both undefined by default: `from?: number`, the start the person chose, and `pinned?: string[]`, the events a replay keeps while other events are opened ([] means the whole range).
2. Exported `clipIds(state)`: `pinned`, else `[event]` when one is open, else the picked ids. Exported `clipSpans(state)`: spansIn(spansOf(job, clipIds(state)), range), or `[range]` when clipIds is empty or nothing is left.
3. `openEvent(id, keepClip = false)`: with keepClip, pinned becomes the present clipIds, before the event changes; without, pinned and from become undefined. When head is under 1 it goes to the START of the event, not its end; with keepClip it does not move. When head is 1 it stays 1.
4. pick, showPhase, showWhole and Esc (keys.ts, `back`) set pinned and from to undefined.
5. `setHead(share)`: head and from become the share, kept between range[0] and range[1] - 0.001. When no span of clipSpans holds it, pinned becomes []: the replay goes from there to the end of the range. `clearHead()`: head 1, from undefined.
6. setRange and the settled end of a gesture leave head and from as they are, unless from is outside the new range: then from becomes undefined.
7. Tests in tests/trace-store.test.ts: each point; change the present test that expects the head at the END of an opened event to its start.

Files: src/app/trace/store.ts, src/app/trace/keys.ts, tests/trace-store.test.ts, tests/trace-follow.test.ts (optional), tests/trace-tabs.test.ts (optional), tests/voice-trace-tools.test.ts (optional)
