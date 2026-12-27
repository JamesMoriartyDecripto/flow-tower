# 525-view 22d: tables that say what they leave out

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/app/trace/{AnalysisWork,AnalysisCost}.tsx, src/app/trace/{workRows,costRows}.ts, tests/trace-cost.test.ts, e2e/trace.spec.ts.
Verify: `run typecheck`, `run test` on tests/trace-cost.test.ts and tests/trace-work.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): kept findings of the review.

1. "Which files kept coming back?" says in its note how many files there are when the table shows fewer: "The 16 most touched of 37 files." The header "Agent" of the tools table becomes "Agent and model".
2. In "By model" a cost with some unknown runs reads "at least $0.120"; ModelRow gets `unknown: number`, with a test.
3. In the scatter chart the word "minutes" no longer covers the last number of the axis: the number carries it ("10 min") and the separate word goes away. Whole numbers have no decimals.
4. In e2e/trace.spec.ts the cost of the event is read from the figure whose label is exactly "Cost": `hasText: 'Cost'` also matches "model cost" of the whole job.

Files: src/app/trace/AnalysisWork.tsx, src/app/trace/AnalysisCost.tsx, src/app/trace/costRows.ts, src/app/trace/workRows.ts (optional), tests/trace-cost.test.ts, tests/trace-work.test.ts (optional), e2e/trace.spec.ts
