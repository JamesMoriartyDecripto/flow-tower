# 551 05: where the money went, and whether the reviews helped

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep (a one-line doc comment on an exported function whose name does not say it all is fine); no lint or type suppression; plain functions; new files under 250 lines, others under 400. Reuse the functions and components this task names: never write a second one that does the same. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/app/trace/board/Chart.tsx, src/app/trace/board/flowModel.ts, src/app/trace/board/FlowChart.tsx, src/app/trace/costRows.ts lines 1-65, src/app/trace/chartRows.ts, src/app/trace/words.ts lines 1-65, tests/trace-board-flow.test.ts. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every test file named below, one at a time; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#551): the two flows of the board, on the chart of step 04.

1. New src/app/trace/board/MoneyFlow.tsx.
   - `moneyItems(phases, hues): FlowItem<TraceEvent>[]`: one item for each agent, phase and end: path [agent, phase name, `Finished` or `Did not finish`], value the known run costs, colour the hue of the agent, strong when it did not finish, sources the runs. No item for a value of 0. At most 5 agents (`other agents`) and 7 phases (`other phases`), with foldStage.
   - `MoneyFlow({ phases, hues, onPick })`: Card `Where did the money go?`, note `The width is the cost. The colour stays with the agent up to the end.`, and ` 3 runs have an unknown cost and are left out.` (`1 run has … is`) when some have none. Orders: agents by cost, the largest first; phases in the order of the job, `other phases` last; Finished, then Did not finish. nodeColor: the hue for an agent; `var(--error)` for Did not finish; else `var(--dim)`. Text is `usd`. Height 350. With a single phase, the phase stage is dropped and the path is [agent, end]. Null with no known cost.
2. New src/app/trace/board/ReviewFlow.tsx.
   - `reviewItems(events, hues): FlowItem<TraceEvent>[]`: one item for each agent, severity and outcome of the findings: path [agent, severity, outcome], value the count, sources the runs that raised them, strong when the outcome is fixed. Outcome names: `Fixed`, `Dropped`, `Postponed`, `Not recorded`.
   - `ReviewFlow({ events, hues, onPick })`: Card `Did the reviews help?`, note `Each objection: who raised it, how serious it was, how it ended.` Orders: agents by count; high, medium, low; Fixed, Postponed, Dropped, Not recorded. nodeColor: the hue for an agent, `var(--live-done)` for Fixed, else `var(--dim)`. Text is the number. Height 330. Null with no finding.
3. Tests in new tests/trace-board-flows.test.ts: the items of each; the failed run is strong and ends in Did not finish; the sum of the items is the known cost; one phase drops the middle stage; 7 agents fold to 5 names; no card with no cost or no finding.

Files: src/app/trace/board/MoneyFlow.tsx+, src/app/trace/board/ReviewFlow.tsx+, tests/trace-board-flows.test.ts+
