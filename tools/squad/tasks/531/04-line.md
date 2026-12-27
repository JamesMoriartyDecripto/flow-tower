# 531 04: the line can be dragged

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; new files under 300 lines, others under 400. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/app/trace/Playhead.tsx, src/app/trace/Lanes.tsx, src/app/trace/laneHands.ts, src/app/trace/Ruler.tsx, src/app/trace/replay.ts, src/app/trace/store.ts (setHead, clearHead, clipSpans), src/app/trace/time.ts (clock), src/app/trace/bar.css lines 100-240. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every tests/trace-*.test.ts and on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#531): the line shows only during a replay and cannot be grabbed: a person cannot choose where the replay starts.

1. Playhead.tsx: always drawn, at lineAt(head, clipSpans(state), from) when that is inside the range. It reads the live range. The thin line has `pointer-events: none`, so events and box selection work under it.
2. In the ruler's height the line has a handle: a `div` with role="slider", tabIndex 0, aria-label "Start of the replay", aria-valuemin 0, aria-valuemax 100, aria-valuenow (percent of the axis), aria-valuetext (clock of that time). 22 px wide to grab, drawn as an amber triangle 11 px wide that points down.
3. Pointer down on the handle: stopPropagation, so Lanes starts no selection; capture the pointer; remember whether a replay was on and stop it. A move calls setHead with the share under the pointer, computed as the ruler's scrub does in Lanes.tsx: move that arithmetic to laneHands.ts as `shareOnAxis(clientX, box, range)` and use it in both. Pointer up or cancel starts the replay again if it was on. While it is held, a small label beside the handle shows the clock.
4. Keys on the handle, with preventDefault and stopPropagation: ArrowLeft and ArrowRight move it by 1% of the visible range, PageUp and PageDown by 10%, Home and End to the ends of the range. Other keys pass. A double click calls clearHead.
5. Lanes.tsx: a press on the ruler calls setHead in place of setState({ head }).
6. bar.css: `cursor: ew-resize; touch-action: none` on the handle, the usual focus outline, and a dimmer line while head is 1 and no start is chosen.
7. Tests in tests/trace-replay.test.ts for shareOnAxis: both ends, the middle, and a point outside the box.

Files: src/app/trace/Playhead.tsx, src/app/trace/Lanes.tsx, src/app/trace/laneHands.ts, src/app/trace/bar.css, tests/trace-replay.test.ts, src/app/trace/Ruler.tsx (optional)
