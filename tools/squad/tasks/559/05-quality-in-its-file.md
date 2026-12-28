# 559-05: the quality rounds live in their own file and can run again

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an existing case changes only where this task says so).
Read tools/squad/runner-core.mjs, tools/squad/runner-rules.mjs, tools/squad/runner-judge.mjs, tests/squad-runner-core.test.ts.
Reuse: everything here exists; the rounds move, they are not written again.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

runner-core.mjs is 353 lines, and the next step runs the quality rounds a second time after a verifier HOLD. In runner-deps.mjs (`changed`) and runner-recover.mjs (`holdTask`) the tree already holds two functions for that step: they are right, leave them as they are.

1. runner-rules.mjs: `Stop` and `stop` move here from runner-core.mjs and are exported, so both files stop an issue the same way.
2. New file tools/squad/runner-quality.mjs: `judge`, `recordedId`, `decisionsFor`, `droppedComment`, the two fix-round messages (`FIX_SENSITIVE`, `FILES_NOT_REGULAR`) and the body of the `for` loop over the rounds move there, with their comments. It exports `qualityRounds(ctx, state)`. `ctx` holds what the loop reads: deps, run, path, issue, limits, the evidence text and a `runFix(dir, tasks)` that runs the steps and gives the commit, so the file does not import runner-core.mjs. `state` is `{ fixes, dropped, open }`, made once by the caller: `fixes` counts the fix rounds done, over every call. Each call reviews at least once, empties `open` first, and starts a fix round only while `fixes` is under `limits.fixRounds`; the fix task's round number is `fixes + 1`, so no task name repeats. With one call the behaviour is the one of today, message by message.
3. src/cli/squad-local.ts:37, `RUNNER_FILES`: add 'runner-quality.mjs' in its alphabetical place.

No test changes: the existing cases of squad-runner-core, squad-runner-contracts, squad-runner-fix-scope and squad-runner-recover prove that nothing moved in behaviour. Run them and tests/squad-local.test.ts.

Files: tools/squad/runner-quality.mjs+, tools/squad/runner-core.mjs, tools/squad/runner-rules.mjs, src/cli/squad-local.ts, tools/squad/runner-deps.mjs, tools/squad/runner-recover.mjs
