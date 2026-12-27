# 534 15: which objections were right

Rules: English only; edit only the files named below; TypeScript strict; no new comment. Every new test must fail without the change. Every file under Files must change, except the ones marked optional: do not finish before all points are done.
Read src/app/trace/AnalysisReviews.tsx, src/app/trace/chartRows.ts, src/app/trace/stats.ts (outcomes), src/app/trace/charts.css (file-table), tests/trace-charts.test.ts lines 1-60.
All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on the test files below; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#534): the page counts how objections ended, but not whether the serious ones were right, nor whose.

1. chartRows.ts: `objectionGrid(reviews)`: rows high, medium, low; columns fixed, dropped, postponed, no outcome recorded; each cell with its count and the runs that raised them; and `byAgent`: for each agent the decided objections (fixed or dropped) and how many were fixed.
2. AnalysisReviews.tsx, card `How did the objections end?`: the grid in place of the bars. A cell above 0 is a button that picks its runs, with a tint of var(--orange) that grows with its count (one hue), the number always readable; 0 is dim; a column that is all 0 is left out. Row and column totals.
3. Under it `Who was right?`: a Bar for each agent, fixed against decided, TONE.check, label `<fixed> of <decided>`; under 10 decided add `few cases` in dim.
4. The verdicts of `Did the objections go down?` stay only in its table.
5. Tests: the grid with every outcome, an agent with no decided objection, a click target only on cells above 0.

Files: src/app/trace/chartRows.ts, src/app/trace/AnalysisReviews.tsx, src/app/trace/Analysis.tsx, src/app/trace/charts.css, tests/trace-charts.test.ts, tests/trace-screen.test.ts (optional)
