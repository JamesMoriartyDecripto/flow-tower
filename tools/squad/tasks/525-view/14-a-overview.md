# 525-view 14a: Analysis, the overview

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/app/trace/{stats,selectors,store,time,tones}.ts, src/app/trace/TraceSpace.tsx, prototypes/run-trace/src/charts.js (overview, standsOut, wrong).
Verify: `run typecheck`, `run test` on tests/trace-charts.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

1. New src/app/trace/chartParts.tsx: Card, Bar, Legend, TableToggle ("Show as a table") and `niceMax(value)` (1, 2 or 5 times a power of ten, tested).
2. New src/app/trace/Analysis.tsx (class `trace-charts panel`), filling the analysis space over the time bar: a scroller with the section Overview, a jump button per section, and the line "12 of 69 events". Everything comes from scopedPhases, so it follows the bar. Cards: the figures of the range with the share of time a model was working; What stands out (remarks; a click picks their events); What went wrong, and when? (a click opens the event in the trace space). No model runs in range: one line says so, and no empty chart.

Files: src/app/trace/Analysis.tsx+, src/app/trace/chartParts.tsx+, src/app/trace/TraceSpace.tsx (optional), src/app/trace/trace.css (optional), tests/trace-charts.test.ts+
