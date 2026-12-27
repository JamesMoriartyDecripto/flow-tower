# 525-view 12g: a time bar that reads at a glance

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/app/trace/{TimeBar,BarControls,Lanes}.tsx, src/app/trace/{trace.css,time.ts}, the rules of .btn and .search in src/app/styles.css.
Verify: `run typecheck`, `run test` on tests/trace-bar.test.ts and tests/trace-replay.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): in the browser the buttons run together with no style, and the pauses are written once per lane without a unit.

1. One row at the top: the job select, Replay, one select for the speed, ‹ and › (aria-label Previous event, Next event), Next problem with its number, Whole job, the search field with the placeholder "Search events", and at the right end the dates and "Showing: …" on one line with an ellipsis. Buttons use .btn, the selects and the field have var(--plate) as background, var(--line) as border and var(--ui) as font. The select shows the job that is open (compare source, project and job, not an index) and its label is "flow-tower #525". `.trace-time` is a flex column of height var(--trace-bar): only the lanes scroll.
2. The overview row starts at the same x as the lanes (122px, and 6px free at the right), so a phase stands over its events. A gap is labelled once, in the ruler, by duration (such as "22 min"), only when the label fits, and the lanes keep just the hatching. A tick label never wraps, and one that would leave the ruler is left out. clock() shows the day only when it changes from the tick before.

Files: src/app/trace/TimeBar.tsx, src/app/trace/BarControls.tsx, src/app/trace/Lanes.tsx, src/app/trace/trace.css, src/app/trace/time.ts (optional), src/app/trace/barModel.ts (optional), tests/trace-bar.test.ts (optional), tests/trace-time.test.ts (optional)
