# 534 03: one row for each node that worked

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; new files under 300 lines, others under 400. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/app/trace/causes.ts, src/app/trace/stats.ts lines 1-110, src/app/trace/view.ts lines 48-66, src/core/trace.ts lines 25-65, tests/trace-causes.test.ts lines 1-40. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every tests/trace-*.test.ts and on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#534): to improve a tower a person must see how each of its nodes did, and which one to look at.

1. New src/app/trace/nodeRows.ts. `interface NodeRow { key: string; node?: string; agent: string; models: string[]; runs: number; finished: number; cost: Cost; lost: number; tools: number; failedTools: number; raised: number; kept: number; dropped: number; undecided: number; events: TraceEvent[] }`, one for each run.node (for runs without one, for each agent), by cost, the most first. `lost` is the known cost of its runs that did not finish. `kept` counts objections fixed or postponed.
2. `proposals(rows)`: `{ row: NodeRow; text: string; look: string; events: TraceEvent[] }[]`, by cost lost then by share. Rules, each needs its evidence:
   - at least 2 runs and at least 20% of them ended truncated-answer: look at `its output limit, or give it less to read`.
   - at least 1 run ended step-cap: `its step limit, or split its task`.
   - at least 2 runs, and 20% of them, ended no-verdict or empty-answer: `its prompt or its model`.
   - at least 5 decided objections and more than 60% dropped: `its prompt: it raises false alarms`.
   - at least 20 tool calls and at least 25% failed: `the tools it can use and how its prompt names them`.
   The text says the evidence with its numbers, e.g. `security did not finish 5 of 17 runs: the answer was cut at its limit.`
3. Tests in tests/trace-nodes.test.ts: the sums, two models on one node, runs with no node, unknown costs; each rule at its limit and just under it; no proposal for a clean job.

Files: src/app/trace/nodeRows.ts+, tests/trace-nodes.test.ts+
