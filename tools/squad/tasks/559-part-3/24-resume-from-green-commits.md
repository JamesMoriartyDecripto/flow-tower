# 559-24: squad:go on a stopped issue goes on from its green commits

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an existing case changes only where this task says so).
Read tools/squad/runner-core.mjs, tools/squad/runner-quality.mjs, tools/squad/runner-recover.mjs, tests/squad-runner-resume.test.ts, tests/squad-runner-recover.test.ts (lines 1 to 130).
steps.sh skips a step whose commit is already in the branch, so running every task again after a stop does only the missing ones.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

1. The run record is one object, owned by `workIssue`: `{ issue, plans, tasks, fixes, held, dropped, open }`. `issue` is `issueKey(issue)`, a sha256 of title and body, a new pure function in runner-recover.mjs. `tasks` is the whole ordered list of the plan's task files (name and text); after a new plan it is the green ones plus the new ones. The object is also the `state` that `qualityRounds` and `verify` change, so there is no second copy.
   It is saved with `deps.saveRun(n, record)` after the task files are first written, after a new plan, after each quality round that ran a fix or recorded drops, and after the HOLD fix step (`held: true`). `deps.clearRun(n)` runs once the draft PR is open and commented.
2. `workIssue` after triage and its sign-off check: `saved = deps.savedRun(n)`; it asks `deps.worktree(issue, saved !== null && saved.issue === issueKey(issue))`. When the answer has `resumed: true`, the record is the saved one: no architect call, the sensitive check runs on every saved plan, the comment is `Resuming: the last run's plan and finished steps are kept.` in place of the plan, and the saved tasks are written again before the steps run. Else it plans as today with an empty record.
   A new plan during a resumed run takes the titles of the finished steps from `tasks` (the text after `: ` on the first line), not from `plan.steps`, because the list can come from two plans.
3. `verify`: with `held` already true, a HOLD stops the issue at once, as a second HOLD does today.

Tests, appended to tests/squad-runner-resume.test.ts with a harness like the one in tests/squad-runner-recover.test.ts (copy only what these cases need), where the fake deps keep one record between two `workIssue` calls:
- a first run stops at `quality` (`no verdict from reviewer`); the second run, same issue, `worktree` answering `resumed: true`: the architect ran once in total, the same task names are written again, the outcome is `pr`, and the record is cleared.
- the same, but the issue body changed: `worktree` gets `false` and the architect runs again.
- a run that dropped a finding and stopped: the brief of the resumed review holds that drop and its reason, and the fix rounds already used still count.
- a resumed run with `held: true` and a HOLD: the issue stops with no new fix step.
- a saved plan that names a sensitive file still stops a resumed run without the sign-off.
Existing harnesses whose fake deps lack the three functions get them as no-ops (`savedRun: () => null`), nothing else.

Skills: tests
Files: tools/squad/runner-core.mjs, tools/squad/runner-quality.mjs, tools/squad/runner-recover.mjs, tests/squad-runner-resume.test.ts, tests/squad-runner-recover.test.ts (optional), tests/squad-runner-core.test.ts (optional), tests/squad-runner-contracts.test.ts (optional), tests/squad-runner-fix-scope.test.ts (optional), tests/squad-runner-fix-paths.test.ts (optional), tests/squad-runner-cli.test.ts (optional)
