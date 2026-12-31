# 588 p2-01: a node says its stage

Rules: English only; edit only the files named below; TypeScript strict; plain functions; doc comments only on exports; append to the existing test files, never rewrite them; invented names in the tests.
Read src/core/schema.ts (the `ops` object, lines 176-196, and how `OPS_KEYS` and `EFFECTS` are made), src/core/resolve.ts (`pickOps`), src/app/ops.ts (how `effect` and `exactly_once` are shown), tests/ops-effect.test.ts.
Reuse: the `effect` field is the pattern to follow everywhere: an enum in `ops`, node over agent through `pickOps`. No new merge code.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#588): Trace groups the runs of a job in plan, work and review. Today it knows the names of the Dev Squad's agents. The tower has to say it. The role classes (src/core/roles.ts) are not enough: they give "general" to an architect and "writing" to a tester.

1. src/core/schema.ts: the exported list `STAGES = ['plan', 'work', 'review'] as const` beside `EFFECTS`, and in `ops` the optional field `stage`: `Which part of a job its runs are, for Trace and Analysis: plan (before the work), work, review (it checks the work). Without it: review when the node's role is a review, else work.`
2. src/app/ops.ts: the inspector shows it as `stage`, as `effect` is shown in the list of facts; no marker on the card.
3. `npm run schema` writes schema/flow-tower.schema.json: run it, or edit the file to what it gives.
4. New file tests/ops-stage.test.ts: a node takes the stage of its agent; its own wins; an unknown stage is an error; the inspector facts have it.

Files: src/core/schema.ts, src/app/ops.ts, schema/flow-tower.schema.json, tests/ops-stage.test.ts+
