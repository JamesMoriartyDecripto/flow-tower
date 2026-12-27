# 535 01: the arithmetic of a header that scrolls

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; new files under 300 lines, others under 400. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/app/trace/laneHands.ts (as an example of the style), tests/trace-bar.test.ts lines 1-20. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every tests/trace-*.test.ts and on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#535): at 1280 px and below the path of nested towers shrinks to nothing, and on a phone the controls on the right are off the screen. This step is the pure part.

1. New src/app/hud/headerScroll.ts. `wheelShift(e, el)`, with `e: { deltaX, deltaY, ctrlKey }` and `el: { scrollLeft, scrollWidth, clientWidth }`: the sideways shift for a mostly vertical wheel, kept inside what is left to scroll; 0 for ctrl, for a mostly horizontal wheel (the browser does it) and when nothing overflows.
2. `edges(el)`: `{ left, right }`, true when something is hidden on that side, with 1 px of tolerance.
3. Tests in tests/header-scroll.test.ts: each case, and both ends.

Files: src/app/hud/headerScroll.ts+, tests/header-scroll.test.ts+
