# 559-04: a step still red gets one new plan for the remaining work

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an existing case changes only where this task says so).
Read tools/squad/runner-core.mjs, tools/squad/runner-recover.mjs, tools/squad/runner-plan.mjs (`taskFiles`), tools/squad/step-scope.mjs (`stepDone`), tests/squad-runner-recover.test.ts, tests/squad-runner-plan.test.ts.
Reuse: `makePlan`, `sensitivePlan`, `approved`, `planComment` (runner-core.mjs); `taskFiles`; `deps.discard`.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

When the repair fails too, the plan is often the cause: a step too big, or a file it does not name.

1. runner-plan.mjs, `taskFiles` takes an optional `from` (default 1), the number of the first step, so a new plan goes on after the green steps and steps.sh never takes a new step for a finished one.
2. runner-core.mjs: when a step of the plan is still red after its repair, and the issue has had no new plan yet, the runner calls `deps.discard`, asks the architect through `makePlan` with an added part (titles of the steps already committed, which stay; the title of the red one; its scrubbed failure, fenced as data; plan only the remaining work), checks the new plan with the same rule as the first (sensitive area or control file: stop, unless this issue is approved), posts it as `New plan for the remaining work:`, writes its tasks from the next free number and runs them. The criteria of the first plan stay the ones the judge, the verifier and the pull request use. `discard` removes the old task files, since they are untracked. A step of the new plan that is still red after its repair stops the issue. A fix step never gets a new plan.

Tests, in tests/squad-runner-recover.test.ts: with step 1 green and step 2 red twice, the new plan's first task is `02-…`, the discard comes before the architect's second call, whose prompt names step 1 as done and holds the failure, and the pull request opens; a red new plan stops; a new plan that names .github/x stops with the sign-off reason; a fix step red twice stops with no architect call; the verifier still gets the first criteria. In tests/squad-runner-plan.test.ts: `from: 3` names the first task `03-…`.

Skills: tests
Files: tools/squad/runner-plan.mjs, tools/squad/runner-core.mjs, tools/squad/runner-recover.mjs (optional), tests/squad-runner-recover.test.ts, tests/squad-runner-plan.test.ts
