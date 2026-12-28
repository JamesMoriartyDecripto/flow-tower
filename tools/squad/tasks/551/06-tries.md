# 551 06: why there was no answer

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep (a one-line doc comment on an exported function whose name does not say it all is fine); no lint or type suppression; plain functions; new files under 250 lines, others under 400. Reuse the functions and components this task names: never write a second one that does the same. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/app/trace/board/Chart.tsx, src/app/trace/chartParts.tsx, src/app/trace/modelCalls.ts lines 25-45, src/app/trace/words.ts lines 30-60, src/core/trace.ts lines 1-60, tests/trace-models.test.ts lines 1-70. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every test file named below, one at a time; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#551): a model stops when it reaches its output limit, and the answer is lost or paid twice. The chart shows every try of the runs where it happened, against the limit.

1. New src/app/trace/board/tries.ts, pure, on callsOf, which modelCalls.ts now exports:
   - `interface TryRow { event: TraceEvent; tries: { step: TraceStep; tokens: number; cut: boolean }[]; lost: boolean }`.
   - `cutRuns(events): TryRow[]`: the runs with at least one call whose `limited` is true, in time order; tries are the calls that record outputTokens, by start; when a run has more than 4, the last 4; lost when the run failed.
   - `cutCost(events): { count: number; cost: number | undefined; share: number | undefined; runs: TraceEvent[]; lost: number }`: the calls with `limited` true: how many, the sum of their known costs (undefined when none is known), its share of the known cost of all the runs, the runs that have one, and how many of those failed.
   - `recordsLimits(events)`: whether some call has `limited` defined.
   - `limitsOf(rows): number[]`: the token counts at which the tries were cut, each once, rising, those within 2% of each other taken as one; at most 3, the most frequent.
2. New src/app/trace/board/TriesChart.tsx, `TriesChart({ events, phases, hues, onPick })`: Card `Why were answers cut short?`. Note: `Length of each try, in tokens (pieces of words). 5 runs hit their limit; 2 of them were lost.` (`1 run hit its limit`, `none was lost`). Null when no call was cut. At most 9 rows, the lost ones first when there are more, then `and 4 more runs` in dim under the chart.
   A row, 40px high: at the left `<agent> · <phase>`, `fit` to 160px (above the bars under a width of 560); then its tries as bars one above the other, from 0 to the longest try or limit, in the agent's hue, a cut one at opacity 0.45 with a 5px end in var(--error); `lost` in var(--error), bold, at the right of a lost one. A dashed vertical line in var(--error) at each limit, with `limit <tokens>` above. The row is a Mark: tip `<agent>, <phase>: 16k tokens, cut; 32k tokens, cut; lost`, pick the run. Legend: the agents drawn, and `cut at the limit`.
3. Tests in new tests/trace-board-tries.test.ts: a run cut and tried again, one lost, one with no `limited` recorded; the cost and the share; the limits merged; 12 cut runs draw 9 rows and say 3 more; no card when nothing was cut.

Files: src/app/trace/modelCalls.ts, src/app/trace/board/tries.ts+, src/app/trace/board/TriesChart.tsx+, tests/trace-board-tries.test.ts+
