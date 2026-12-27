# 525-view 14b: Analysis, the time

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/app/trace/{Analysis,chartParts}.tsx, src/app/trace/{stats,store,time,view}.ts, prototypes/run-trace/src/charts.js (phaseTime, spend).
Verify: `run typecheck`, `run test` on tests/trace-charts.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

1. New src/app/trace/chartRows.ts, pure and tested: `phaseTimes(phases)` and `spendSteps(events, axis, range)`.
2. New src/app/trace/AnalysisTime.tsx, the section Time: Where did the time go? by phase, working against total; How did the spend grow? on the scale of the bar, one dot per run, a click opens it. Both with their table.

Files: src/app/trace/AnalysisTime.tsx+, src/app/trace/chartRows.ts+, src/app/trace/Analysis.tsx, src/app/trace/trace.css (optional), tests/trace-charts.test.ts (optional)
