# 551 07: what each review round gave

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep (a one-line doc comment on an exported function whose name does not say it all is fine); no lint or type suppression; plain functions; new files under 250 lines, others under 400. Reuse the functions and components this task names: never write a second one that does the same. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/app/trace/board/Chart.tsx, src/app/trace/chartRows.ts, src/app/trace/chartParts.tsx, src/app/trace/words.ts, src/app/trace/stats.ts lines 25-45, tests/trace-charts.test.ts lines 1-105. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every test file named below, one at a time; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#551): is one more round of review worth its cost?

1. chartRows.ts, reviewRounds, grown, not copied: each round gains `cost: Cost` (costOf of all the runs of the phase), `lost: number` (its runs that failed) and `objections: { finding: TraceFinding; event: TraceEvent }[]` (of its runs, the fixed first, then high, medium, low). `runs` and `severity` stay as they are, and so does which phases are a round, plus one: a phase of kind `review` whose runs all failed is a round too, with no verdict in `runs`.
2. New src/app/trace/board/RoundsChart.tsx, `RoundsChart({ phases, onPick })`: Card `What did each review round give?`, note `One circle for each objection: H high, M medium, L low. The bar is what the round cost.` Null with no round. With more than 6 rounds, the last 6, and the note adds ` The last 6 of 9 rounds.`
   A round: its name (strong) and `$0.059` under it at the left, 116px (above under a width of 560); circles of radius 13, 34px apart, that wrap to more lines when the width ends: var(--live-done) filled with a dark letter when fixed, else only a 2.5px stroke var(--dim) with a light letter; under them the bar of the cost, 9px high, on one scale for all the rounds, var(--dim); at the right end of the first line `2 fixed`, `none fixed`, or `no objection`, and `1 answer lost` in var(--error) under it when lost. Heights follow the lines, so rounds never overlap.
   A circle is a Mark: tip `<severity>, <file>: <what>` cut to 200 characters, then ` · ` and outcomeLine; pick its run. The bar is a Mark: tip `<name>: <cost>`, pick all the runs of the round.
   Legend: `fixed`, `not fixed`, `cost of the round`.
3. Tests: tests/trace-charts.test.ts for reviewRounds; new tests/trace-board-rounds.test.ts for the chart: 8 rounds, a round with a lost answer and no objection, the reason of a dropped objection in the name of its circle, no card without a review.

Files: src/app/trace/chartRows.ts, src/app/trace/board/RoundsChart.tsx+, tests/trace-charts.test.ts, tests/trace-board-rounds.test.ts+
