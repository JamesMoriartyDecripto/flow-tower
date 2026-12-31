# 588 p2-02: the phases of a job come from its tower

Rules: English only; edit only the files named below; TypeScript strict; plain functions; doc comments only on exports; append to the existing test files, never rewrite them; invented names in the tests.
Read src/core/trace-job.ts, src/core/roles.ts (`classifyNode`), src/server/traces.ts, src/server/plugin.ts lines 170-175, tests/trace-job.test.ts, tests/traces-route.test.ts.
Reuse: `classifyNode` (src/core/roles.ts:127 on), `STAGES` and `ops.stage` (src/core/schema.ts). The two maps of the handler follow the pattern of `repos`.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#588): `REVIEW_AGENTS` and `PLAN_AGENTS` in src/core/trace-job.ts:4-5 are names of the Dev Squad's agents. Another tower gets no plan and no review from them.

1. New file src/core/trace-stage.ts: `type Stage` (from `STAGES`) and `stagesOf(towers: ResolvedTower[])`, which gives a function `(tower: string | null, node: string | null) => Stage | undefined`. The key is the `name` of the tower and the `key` of the node ("layer.node"). The stage is `node.ops.stage`; without it, `review` when `classifyNode` gives the role review; else undefined. When several towers have the same name, a stage that is declared wins over a role.
2. src/core/trace-job.ts: `buildJob(key, runs, events, stageOf = () => undefined)`. The two sets go away. `kindOf`: a run with a verdict or a finding is review; else the stage of the row's `tower` and `node`; `plan` counts only before the first work or review, as today, and is work after it; undefined is work. A run needs the `tower` and `node` of its row here: find the smallest way, for example a map from run id to stage made in `buildJob`.
3. src/server/traces.ts: `tracesHandler(path, repos, towers = () => [])`, `towers` a function that gives the towers of the workspace, read at each request; `/job` builds the job with `stagesOf(towers())`. The doc comment says so, and calls the store "the trace store", not the squad's; the same in the top comment of src/server/trace-db.ts. src/server/plugin.ts passes `Object.values(state?.workspace.towers ?? {})`.
4. Tests. tests/trace-job.test.ts: the cases that use the old names now pass a `stageOf` that gives the same stages, with the same expected phases; new: with no `stageOf` an agent named `reviewer` without a verdict is work. New file tests/trace-stage.test.ts: declared, by role, unknown tower, unknown node, null, two towers with one name. tests/traces-route.test.ts: a job of a tower whose node has `stage: plan` starts with the phase Plan.

Files: src/core/trace-stage.ts+, src/core/trace-job.ts, src/server/traces.ts, src/server/trace-db.ts, src/server/plugin.ts, tests/trace-job.test.ts, tests/trace-stage.test.ts+, tests/traces-route.test.ts, tests/trace-feed.test.ts (optional)
