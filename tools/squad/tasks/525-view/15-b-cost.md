# 525-view 15b: Analysis, the cost

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/app/trace/{Analysis,chartParts,AnalysisTime}.tsx, src/app/trace/{workRows,stats,store,tones}.ts, prototypes/run-trace/src/charts.js (costs, scatter).
Verify: `run typecheck`, `run test` on tests/trace-cost.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

1. Section Cost: What drove the cost? by phase and agent; by model a table with runs, cost, time and share of input cached; Which runs were slow or expensive? minutes against cost, one dot per run.
   A cost that is not known is written "unknown", left out of the bars, and the card says how many runs that is.
2. Agents get at most five hues in a fixed order by their total cost in the whole job, the rest grey, and the legend names them. The rows and the hues come from new src/app/trace/costRows.ts, pure and tested.

Files: src/app/trace/AnalysisCost.tsx+, src/app/trace/costRows.ts+, src/app/trace/Analysis.tsx, src/app/trace/tones.ts (optional), src/app/trace/trace.css (optional), tests/trace-cost.test.ts+
