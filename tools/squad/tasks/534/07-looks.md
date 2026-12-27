# 534 07: colours, columns and labels that can be read

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; new files under 300 lines, others under 400. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/app/trace/costRows.ts lines 1-60, src/app/trace/AnalysisCost.tsx, src/app/trace/charts.css, src/app/trace/AnalysisWork.tsx (the file table), tests/trace-cost.test.ts (if it exists). All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every tests/trace-*.test.ts and on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#534): two agents have nearly the same colour, the last columns of the file table are hidden without a sign, and the last label of the dots is cut.

1. costRows.ts: the first five agents get colours that differ in hue, not only in lightness: orange, cyan, green, violet, yellow, as CSS variables with a value for the light theme too, in charts.css. Red stays for what failed.
2. A table that is wider than its card shows a fade on the side where more is hidden (CSS only, with background-attachment local and scroll), and its first column stays in place.
3. AnalysisCost.tsx, the dots: the first label of the time axis starts at the axis and the last ends at the right border (textAnchor start, middle, end), so none is cut.
4. A test that the five colours are five different values.

Files: src/app/trace/costRows.ts, src/app/trace/AnalysisCost.tsx, src/app/trace/charts.css, tests/trace-cost.test.ts (optional), tests/trace-charts.test.ts (optional), src/app/trace/AnalysisWork.tsx (optional)
