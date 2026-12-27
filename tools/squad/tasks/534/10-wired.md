# 534 10: the comparison reaches the page, and the colours are the right ones

Rules: English only; edit only the files named below; TypeScript strict; no new comment. Every new test must fail without the change. Every file under Files must change, except the ones marked optional: do not finish before all points are done.
Read src/app/trace/normal.ts, src/app/trace/Analysis.tsx lines 100-225, src/app/trace/AnalysisAnswers.tsx, src/app/trace/store.ts lines 160-180, src/app/trace/charts.css lines 110-200, tests/trace-normal.test.ts, tests/trace-answers.test.ts.
All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on the test files below; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#534): Analysis.tsx passes `comparison={undefined}`, so `Is this normal?` never answers. The app has one dark theme, and charts.css changes the chart colours when the system is light, so they are too dark to tell apart.

1. normal.ts: `comparisonOf(job: TraceJobKey, jobs)`: undefined when summaryOf finds none, else compare(summary, jobs).
2. AnalysisPanel gets `comparison` as a prop; Analysis() reads `jobs` from the trace store and passes comparisonOf(job, jobs). When `jobs` is empty as Analysis mounts, it calls the store's refresh() once.
3. AnalysisAnswers, `Is this normal?`: with rows, a table: Figure, This job, Usual, and the word; a row that is not `as usual` has its word in var(--amber). Note of the card: `Usual is the middle value of the <n> earlier jobs of this tower.` When comparison is undefined: `This job was opened from a file, so there are no earlier jobs to compare it with.`
4. charts.css: remove the `prefers-color-scheme` block. --cost-yellow becomes #c08e12.
5. charts.css, `.scroll-x`: the fade shows a dark block at both sides although nothing is hidden. Use `var(--fade-bg, #08172f)` for the two covers and make them 24px wide and opaque at the edge, so the shade shows only when the table really scrolls. The sticky first column uses the same colour.
6. Tests: comparisonOf for a listed job and for a file; AnalysisPanel with a comparison shows the usual cost.

Files: src/app/trace/normal.ts, src/app/trace/Analysis.tsx, src/app/trace/AnalysisAnswers.tsx, src/app/trace/charts.css, tests/trace-normal.test.ts, tests/trace-answers.test.ts, tests/trace-charts.test.ts (optional), tests/trace-screen.test.ts (optional)
