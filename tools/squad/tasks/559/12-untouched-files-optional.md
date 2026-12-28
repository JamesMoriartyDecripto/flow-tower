# 559-12: a listed file nobody touched becomes optional in the second run

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an existing case changes only where this task says so).
Read tools/squad/runner-deps.mjs (`redOf`), tools/squad/runner-recover.mjs (`repairTask`), tools/squad/runner-core.mjs (`runSteps`), tools/squad/files-check.mjs, tools/squad/steps.sh (the files check), tests/squad-runner-steps.test.ts, tests/squad-runner-recover.test.ts.
Reuse: the ` (optional)` mark that files-check.mjs already reads.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

A real run failed four times on one premise. The code was right and the project check was green, but the plan listed src/parse.mjs, which the step did not need. steps.sh printed `files check: missing src/parse.mjs` and then `RED after step 01-…: files listed in the task were not touched`. The coder said twice that the file needs no change, the new plan listed it again, and the issue stopped.

1. runner-deps.mjs, `redOf`: when the RED line says `files listed in the task were not touched`, the line right before it, `files check: missing <a>, <b>`, joins `failure`, and `red` gains `missing`, the list of its paths. In every other red `missing` is an empty list. A name is split only on the separator files-check.mjs prints.
2. runner-recover.mjs, `repairTask(task, failure, missing = [])`: on the last `Files:` line each entry that names a missing path gets ` (optional)` once; the other entries stay as they are. When `missing` is not empty the section also says that the project check was green, and that for each of these files the coder either makes the change the items ask for, or leaves it and says in `Known gaps:` why the step is complete without it.
3. runner-core.mjs, `runSteps` passes `r.red.missing`.

Tests. In tests/squad-runner-steps.test.ts: that output gives `missing` with its two paths and a `failure` that holds both lines; a red check gives an empty `missing`. In tests/squad-runner-recover.test.ts: `repairTask` marks only the missing entry, also one with a `+`, never twice, and names it in the section; through `workIssue`, a step red for a missing file is written again with that file optional, and its green second run opens the pull request with no new plan. An existing case that compares the whole `red` value gains `missing: []`.

Skills: tests
Files: tools/squad/runner-deps.mjs, tools/squad/runner-recover.mjs, tools/squad/runner-core.mjs, tests/squad-runner-steps.test.ts, tests/squad-runner-recover.test.ts
