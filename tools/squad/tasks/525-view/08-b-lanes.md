# 525-view 08b: the lanes, by hand

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/app/trace/Lanes.tsx, src/app/trace/{barDrag,store,barModel}.ts, prototypes/run-trace/src/timeline.js lines 86-139.
Verify: `run typecheck`, `run test` on tests/trace-drag.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

1. The lanes: the wheel zooms at the pointer and Shift + wheel or a sideways wheel pans; when the lanes overflow the wheel scrolls them and Ctrl + wheel zooms. Pressing the ruler and dragging moves the playhead. Dragging on an empty part of the lanes picks the events in the box, Shift adds, a click on empty space clears the pick. Ctrl, Meta or Shift + click on an event adds it to the pick or takes it out.
   The wheel listener is not passive, so the page never zooms with it.

Files: src/app/trace/Lanes.tsx, src/app/trace/laneHands.ts+, src/app/trace/trace.css (optional)
