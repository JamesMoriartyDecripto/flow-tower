# 525-view 14c: Analysis, the reviews

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/app/trace/{Analysis,chartParts,AnalysisTime}.tsx, src/app/trace/{chartRows,stats,tones}.ts, prototypes/run-trace/src/charts.js (rounds).
Verify: `run typecheck`, `run test` on tests/trace-charts.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

1. chartRows.ts gains `reviewRounds(phases)`: per review phase its findings by severity and its runs with their verdicts.
2. New src/app/trace/AnalysisReviews.tsx, the section Reviews: Did the reviews converge? findings per review phase by severity with each verdict; How did the objections end? fixed, dropped, postponed, no outcome recorded. Severity and outcome are always written, never colour alone. No reviews in range: the section is not there.

Files: src/app/trace/AnalysisReviews.tsx+, src/app/trace/chartRows.ts (optional), src/app/trace/Analysis.tsx, src/app/trace/trace.css (optional), tests/trace-charts.test.ts (optional)
