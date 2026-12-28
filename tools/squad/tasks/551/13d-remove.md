# 551 13d: the old page goes

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep (a one-line doc comment on an exported function whose name does not say it all is fine); no lint or type suppression; plain functions; new files under 250 lines, others under 400. Reuse the functions and components this task names: never write a second one that does the same. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/app/trace/Analysis.tsx, src/app/trace/chartParts.tsx, src/app/trace/charts.css, src/app/trace/tables.css, tests/trace-answers.test.ts, tests/trace-models.test.ts, then search as point 2 says.
Verify: `run typecheck`, `run test` on every test file named below, one at a time; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#551): the board replaced these files, and nothing draws them any more.

1. Delete with delete_file, before anything else: src/app/trace/AnalysisAnswers.tsx, AnalysisTime.tsx, AnalysisModels.tsx, AnalysisReviews.tsx, AnalysisWork.tsx, AnalysisCost.tsx, AnalysisTrend.tsx, AnalysisReads.tsx (all in src/app/trace/).
2. Remove TableToggle from chartParts.tsx. Then for each export of chartRows.ts, costRows.ts, workRows.ts, modelCalls.ts and nodeRows.ts, search its name in src/: one that no other file in src/ uses, and its own file does not use either, goes with its tests; one used only in its own file loses `export`, unless a test imports it.
3. charts.css and tables.css: for each class, search it in src/app: a rule whose class nothing draws goes. Do not touch a rule still used. charts.css ends under 400 lines.
4. tests/trace-answers.test.ts keeps the tests of hasNode and NodeTable only; tests/trace-models.test.ts loses the describe `model cards markup`.

Files: src/app/trace/AnalysisAnswers.tsx, src/app/trace/AnalysisTime.tsx, src/app/trace/AnalysisModels.tsx, src/app/trace/AnalysisReviews.tsx, src/app/trace/AnalysisWork.tsx, src/app/trace/AnalysisCost.tsx, src/app/trace/AnalysisTrend.tsx, src/app/trace/AnalysisReads.tsx, src/app/trace/chartParts.tsx, src/app/trace/charts.css, tests/trace-answers.test.ts, tests/trace-models.test.ts, src/app/trace/tables.css (optional), src/app/trace/chartRows.ts (optional), src/app/trace/costRows.ts (optional), src/app/trace/workRows.ts (optional), src/app/trace/modelCalls.ts (optional), src/app/trace/nodeRows.ts (optional), tests/trace-charts.test.ts (optional), tests/trace-cost.test.ts (optional), tests/trace-work.test.ts (optional), tests/trace-nodes.test.ts (optional)
