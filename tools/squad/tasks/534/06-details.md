# 534 06: the details, folded and corrected

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; new files under 300 lines, others under 400. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/app/trace/Analysis.tsx, src/app/trace/AnalysisTime.tsx, src/app/trace/AnalysisWork.tsx, src/app/trace/AnalysisReviews.tsx, src/app/trace/chartRows.ts, src/app/trace/workRows.ts, tests/trace-charts.test.ts, tests/trace-work.test.ts. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every tests/trace-*.test.ts and on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#534): the charts come before the answers, some help nobody, and cards with no data are drawn empty.

1. Analysis.tsx: after the answers and the figures of `In this range`, the sections Time, Reviews, Work and Cost are each a `<details>` with its name as summary, closed at first. A jump button opens its section and scrolls to it.
2. Remove the card `How did the spend grow?` with spendSteps, and `How did the work change?` with phaseMix, with their tests; keep toneCounts, which the voice uses.
3. A card with no data is not drawn, and a section with no card neither: no checks, no tools, no files, no reviews, no cost.
4. `In this range`: the note `A model was working for N% of the time` counts nights as lost. In its place: `<busy> with a model at work. The longest pause was <duration>.`, from longestPause.
5. Reviews: `Did the reviews converge?` becomes `Did the objections go down?`, its note `Objections in each review, by how serious they are.` No text on the page says `finding` or `converge`.
6. Work: the note of the files says `Files that runs edited, or that an objection names.` and the header names the columns on hover.

Files: src/app/trace/Analysis.tsx, src/app/trace/AnalysisTime.tsx, src/app/trace/AnalysisWork.tsx, src/app/trace/AnalysisReviews.tsx, src/app/trace/chartRows.ts, src/app/trace/workRows.ts, tests/trace-charts.test.ts, tests/trace-work.test.ts, src/app/trace/charts.css (optional), e2e/trace.spec.ts (optional)
