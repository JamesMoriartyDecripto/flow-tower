# 559-06: a verifier HOLD becomes a fix step

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an existing case changes only where this task says so).
Read tools/squad/runner-core.mjs, tools/squad/runner-quality.mjs, tools/squad/runner-recover.mjs, tools/squad/runner-judge.mjs (`isConcreteFile`), tests/squad-runner-recover.test.ts, tests/squad-runner-steps.test.ts.
Reuse: `holdTask` (runner-recover.mjs), `deps.changed` (runner-deps.mjs), `qualityRounds`, `runSteps` with its repair, `isConcreteFile`, `isNotRegular`, `controlEntry`, `SENSITIVE` and the two fix-round messages. All exist; this step wires them.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

A HOLD stops the issue today, and so does a verifier run that hits its step cap, although nothing is known to be wrong then. The verifier part of `workIssue` becomes a function `verify` in runner-core.mjs that gives `{ verdict, text }`.

1. `verify`: a run that did not finish (`ok` false), or whose first line is neither PASS nor HOLD, is asked once more, after `guard`. A second one stops with today's `verifier held the change` reason.
2. On the first HOLD, the files of the fix are those of the plan that ran (the first plan, and the new one when there was one) and those of `deps.changed`, without the `+` marks, each once, only those that pass `isConcreteFile`, without tools/squad/tasks/. A path that is not a regular file is left out. The verdict's text and the files pass the rule of a fix round: `SENSITIVE` or a control file stops with the `FIX_SENSITIVE` reason. No file left stops with the `verifier held the change` reason. Otherwise the runner posts `Verifier held the change, one fix step follows:` with the verdict, writes the `holdTask`, runs it with `runSteps`, calls `qualityRounds` again with the same state, and asks the verifier again. A second HOLD stops as today.

Tests, in tests/squad-runner-recover.test.ts: HOLD then PASS opens the pull request, with one more review between the two verifier calls; HOLD twice stops with the second verdict; an unfinished run then PASS opens it with no fix step; two unfinished runs stop; a HOLD whose text names an authentication problem stops with the sensitive reason and writes no task; the fix task lists the files of the plan and of the branch, each optional and once; with `fixRounds: 1` already used before the HOLD, a finding kept after it stays open and no second review-fix task is written. In tests/squad-runner-steps.test.ts: `changed` splits the names git gives and diffs against origin/main...HEAD.

Skills: tests
Files: tools/squad/runner-core.mjs, tools/squad/runner-quality.mjs (optional), tools/squad/runner-recover.mjs (optional), tests/squad-runner-recover.test.ts, tests/squad-runner-steps.test.ts, tests/squad-runner-core.test.ts (optional), tests/squad-runner-contracts.test.ts (optional)
