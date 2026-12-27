# 525-view 08a: the range, by hand

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/app/trace/TimeBar.tsx, src/app/trace/{store,barModel}.ts, prototypes/run-trace/src/timeline.js lines 86-139.
Verify: `run typecheck`, `run test` on tests/trace-drag.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

1. New src/app/trace/barDrag.ts, pure: `movedRange(range, side, delta)` for the start handle, the end handle or the whole window, `zoomed(range, at, delta)` keeping the point under the pointer still, `panned(range, delta)`; all inside 0 to 1 and never narrower than 0.004. Tests for each.
2. The overview gets two handles (buttons with aria-label "Start of the visible range" and "End of the visible range") that drag and move by 1% with the left and right arrows, and a window that drags; a plain click on the window still reaches the phase under it.

Files: src/app/trace/barDrag.ts+, src/app/trace/TimeBar.tsx (optional), src/app/trace/trace.css (optional), tests/trace-drag.test.ts+
