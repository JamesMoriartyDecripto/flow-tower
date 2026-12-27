# 531 07: four faults of the first trial

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression; plain functions. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
The code of points 1 to 5 is already in the working tree, with tests in tests/trace-replay.test.ts: check it, and add the tests still missing to tests/trace-store.test.ts (pick closes the open event, an empty pick does not; setHead near the end of the range stays MIN_SPAN inside it).
Read src/app/trace/Playhead.tsx, src/app/trace/useReplay.ts, src/app/trace/keys.ts, src/app/trace/clip.ts, in src/app/trace/store.ts the functions clipIds, openEvent, setHead, step, nextProblem and pick, in src/app/trace/Lanes.tsx the callback onOpen, tests/trace-store.test.ts lines 1-60, tests/trace-replay.test.ts lines 1-40. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every tests/trace-*.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#531): the line and the selection must do what the hand asks.

1. Playhead.tsx: a pointer that only passes over the handle moves the line. onMove does nothing unless the handle has the pointer (`e.currentTarget.hasPointerCapture(e.pointerId)`), and onUp nothing unless a drag was on.
2. With reduced motion a replay of the whole range stops after one step, because step(1) opens an event without keepClip and that event becomes the clip. `step(direction, keepClip = false)` passes it on to openEvent; useReplay passes true. Move what one reduced tick does to an exported function `stepReplay()` in useReplay.ts.
3. An open event wins over the picked ones, so Ctrl on a second event replays only the first. `pick(ids, add)`: when the new picked set is not empty, event becomes undefined. In Lanes.tsx, onOpen with Ctrl, Cmd or Shift while an event is open and nothing is picked starts from that event: both are picked.
4. keys.ts, `back`: each of its three steps also sets head to 1 when no replay is on, so the tower is whole again.
5. clip.ts exports MIN_SPAN and store.ts uses it in place of HEAD_INSET.
6. Tests: stepReplay on a job of three events with nothing selected goes through all three and then stops; with two picked, only through those; pick closes the open event and an empty pick does not; Esc after a replay gives head 1, and leaves it alone while playing. Put the choice of ids of point 3 in a pure function `pickedWith(event, picked, id)` in laneHands.ts, with a test: nothing picked and an event open, the same event again, one already picked.

Files: src/app/trace/Playhead.tsx, src/app/trace/useReplay.ts, src/app/trace/store.ts, src/app/trace/keys.ts, src/app/trace/clip.ts, src/app/trace/Lanes.tsx, src/app/trace/laneHands.ts, tests/trace-replay.test.ts, tests/trace-store.test.ts, tests/trace-keys.test.ts (optional), tests/trace-lanes.test.ts (optional), tests/trace-tabs.test.ts (optional)
