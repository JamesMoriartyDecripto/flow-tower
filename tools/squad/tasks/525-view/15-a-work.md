# 525-view 15a: Analysis, the work

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/app/trace/{Analysis,chartParts}.tsx, src/app/trace/{chartRows,stats,store}.ts, prototypes/run-trace/src/charts.js (files, tools, mix, checks).
Verify: `run typecheck`, `run test` on tests/trace-work.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

1. Section Work: Which files kept coming back? (a table file by phase, how many runs edited it and how many findings name it, 16 rows, a click on the name searches it); Who used which tools? (calls and failed calls by agent and model, the 10 most used tools); How did the work change? (share of read, edit, check and failed calls per phase); Did the checks pass? (at once, after a fix, still failing).
2. The rows come from new src/app/trace/workRows.ts, pure and tested.

Files: src/app/trace/AnalysisWork.tsx+, src/app/trace/workRows.ts+, src/app/trace/Analysis.tsx, src/app/trace/trace.css (optional), tests/trace-work.test.ts+
