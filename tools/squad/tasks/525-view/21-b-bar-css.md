# 525-view 21b: the ruler and the style of the bar

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/app/trace/{Lanes,TimeBar}.tsx, src/app/trace/barModel.ts, src/app/trace/trace.css, tests/trace-bar.test.ts.
Verify: `run typecheck`, `run test` on tests/trace-bar.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): in the browser the label of a pause is written over the label of a tick ("20:00" and "22 min"), a pause that starts before the visible range writes its label over the lane names, and trace.css has grown past 500 lines.

1. A pure `clearGaps` in barModel.ts keeps the gaps whose label starts inside the visible part, fits in the gap, and does not touch the label of a shown tick (widths in pixels as arguments); Lanes.tsx uses it. Tests for each of the three rules.
2. The rules of the time bar (.trace-time, .bar-controls, .bar-showing, .overview, .lanes and all that is inside them, .gap, .ev, .strip, .lasso, .playhead) move from trace.css to a new src/app/trace/bar.css, imported by TimeBar.tsx, with their `.trace.compact` variants; both files stay under 300 lines. `.ruler` has overflow hidden. `.trace-time`, `.who` and `.lanes-ruler` have var(--bg) as background, because var(--panel-solid) lets the tower show through. Under `.trace.compact` `.who` has letter-spacing 0.04em.

Files: src/app/trace/barModel.ts, src/app/trace/Lanes.tsx, src/app/trace/TimeBar.tsx, src/app/trace/trace.css, src/app/trace/bar.css+, tests/trace-bar.test.ts
