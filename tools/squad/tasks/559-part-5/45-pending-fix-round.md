# 559-45: a resume finishes the fix round that stopped halfway

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file.
Read tools/squad/runner-quality.mjs, tools/squad/runner-core.mjs lines 240-315, tests/squad-runner-gh-patient.test.ts from line 160 (a fake `deps` for the whole runner).
Reuse: `decisionsFor`, `fixTasks`, `fixPaths` (runner-quality.mjs and runner-judge.mjs), `deps.saveRun`, `deps.writeTasks`, `deps.decide`, `ctx.runFix`.
Verify: `run typecheck`, then `run test tests/squad-runner-pending-fix.test.ts`; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

The defect: a fix round has up to several steps (`91-review-fixes-1`, `-2`). When the first is committed and the second stops the issue, the resume reviews again and makes a new round 1 with other findings and the same names. steps.sh skips `91-review-fixes-1` as already committed, and its new findings are recorded as fixed.

1. In `qualityRounds`, before the fix tasks are written, the round is saved in the state: `state.pendingFix = { round, tasks, decisions }`, where `tasks` are the fix tasks and `decisions` is what `decisionsFor(inRepo, q.runs, 'fixed')` returns, then `await deps.saveRun(n, state)`.
2. One function runs `state.pendingFix`: it writes the tasks, runs them with `ctx.runFix`, sets `state.fixes` to the round, records each decision with the commit, sets `state.pendingFix` to null and saves the run. The normal round calls it right after item 1.
3. `qualityRounds` calls the same function first, before any review, when the state it gets has a pending fix. A state saved by an older runner has no such field and works as now.

Tests, in the new tests/squad-runner-pending-fix.test.ts, calling `qualityRounds(ctx, state)` with small fakes: a round whose `runFix` throws leaves the pending fix in the last saved state, with its tasks and decisions, and `state.fixes` unchanged; the same state given again runs the same tasks before the first review, records those findings as fixed with the commit, and the next round is number 2; a state with no pending fix starts with a review.

Skills: tests
Files: tools/squad/runner-quality.mjs, tests/squad-runner-pending-fix.test.ts+
