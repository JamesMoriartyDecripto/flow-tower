# 559-05: a verifier HOLD becomes a fix step

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an existing case changes only where this task says so).
Read tools/squad/runner-core.mjs, tools/squad/runner-recover.mjs, tools/squad/runner-judge.mjs (`fixTask`, `isConcreteFile`), tools/squad/runner-deps.mjs, tests/squad-runner-recover.test.ts, tests/squad-runner-core.test.ts.
Reuse: the shape of `fixTask` for the task text; `isConcreteFile`; `runSteps` with its repair; `SENSITIVE`, `controlEntry` and the `FIX_SENSITIVE` stop; the quality loop, which moves into a function of runner-core.mjs so it can run a second time.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

A HOLD stops the issue, and so does a verifier run that hits its step cap, although nothing is known to be wrong then.

1. runner-core.mjs: a verifier run that did not finish, or whose first line is neither PASS nor HOLD, is asked once more; a second one stops with today's `verifier held the change` reason.
2. runner-deps.mjs: a dep `changed(path)` gives the files the branch changed against the merge base with origin/main (`git diff -z --name-only origin/main...HEAD`).
3. runner-recover.mjs, `holdTask(verdict, { issue, files, rules })`: a task named `99-verifier-fixes.md` that holds the verdict in the `<finding-data>` fence, asks to fix what it names and nothing else, and whose `Files:` line lists each file as `(optional)`; null when no file is left.
4. runner-core.mjs: on the first HOLD, the files are those of the plan that ran and of `deps.changed`, without the `+` marks, those that pass `isConcreteFile`, each once, without tools/squad/tasks/. The verdict's text and the files pass the same sensitive-area and control-file rule as a fix round. The runner posts `Verifier held the change, one fix step follows:` with the verdict, runs the step, then the quality rounds and the verifier again. The count of fix rounds goes on, it does not start again, and task names never repeat. A second HOLD stops as today.

Tests, in tests/squad-runner-recover.test.ts: HOLD then PASS opens the pull request, with one more review between the two; HOLD twice stops; an unfinished run then PASS opens it with no fix step; two unfinished runs stop; a HOLD that names an auth problem stops with the sensitive reason; the fix task lists only optional files. In tests/squad-runner-core.test.ts, "stops when the verifier holds the change" gives two HOLD answers, and any other existing case with a held or failed verifier gives its answer twice; their expectations stay.

Skills: tests
Files: tools/squad/runner-core.mjs, tools/squad/runner-recover.mjs, tools/squad/runner-deps.mjs, tests/squad-runner-recover.test.ts, tests/squad-runner-core.test.ts, tests/squad-runner-steps.test.ts (optional), tests/squad-runner-contracts.test.ts (optional), tests/squad-acceptance.test.ts (optional)
