# 525-view 12b: the time tower stands in the free area

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/app/trace/{TimeTower.tsx,framing.ts}, freeRect in src/app/scene/hudFrame.ts and its useFrame that calls camera.setViewOffset (lines 145-160).
Verify: `run typecheck`, `run test` on tests/trace-camera.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): in the browser the tower is centred on the whole window, so its lower floors are behind the time bar and wide floors are cut.

1. New src/app/trace/useTraceFrame.ts takes the camera effect and the ResizeObserver out of TimeTower.tsx. The centre of the projection moves, smoothly, to the middle of freeRect with camera.setViewOffset, as useHudFrame does. The panels are found again when they mount after the tower (a MutationObserver on `.hud`, or observe them on the next frame when they are missing), and the view offset is cleared when the tower unmounts.
2. framing.ts gains `distanceFor(framing, fovDegrees, free: { w: number; h: number }, viewport: { width: number; height: number })`: the distance at which both the width and the height fit the free area, the height through the vertical angle and the width through pixels per world unit. The whole job counts the tallest stack above the top floor and the depth of the floors. One event is framed with its stack: target at half of its height, height at least 4. Tests: a wide floor in a low window, a tall tower in a narrow one.

Files: src/app/trace/useTraceFrame.ts+, src/app/trace/TimeTower.tsx, src/app/trace/framing.ts, tests/trace-camera.test.ts
