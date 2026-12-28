# 559-03: a red step runs once more, with its failure in the task

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an existing case changes only where this task says so).
Read tools/squad/runner-core.mjs, tools/squad/runner-judge.mjs (`fixTask`, `stripFence`), tools/squad/runner-deps.mjs (`steps`, `leftovers`), tests/squad-runner-core.test.ts (`fakeDeps`).
Reuse: `stripFence` and the `<finding-data>` fence of `fixTask`; `scrub` and `lastLines` (runner-rules.mjs); `deps.steps`, `deps.leftovers`, `deps.writeTasks`.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

A red step ends the issue today, although most need one more look at the failure: 10 of 14 stops in #559 were a red step.

1. New file tools/squad/runner-recover.mjs with the pure function `repairTask(task, failure)`: from `{ name, text }` it gives the same name and the same text, followed by a short section. The section says that the last run of this step went red, that its edits are still in the tree and are to be continued, not started again, and holds the scrubbed failure inside a `<finding-data>` fence, named as data. The `Files:` line must stay the last one that counts, so the section goes before it.
2. runner-core.mjs, `runSteps` takes the task files it runs. On a result that is not ok and has `red`, it finds the task by its name without `.md`, checks the budget and the time (`guard`), posts `Step <name> went red, running it once more.` on the issue, writes the repaired task and calls `deps.steps` again with `deps.leftovers(path)` as `adopt`. Each step is repaired at most once per call of `runSteps`; a later step of the same folder that goes red has its own repair. A red with no `red`, or a second red of the same step, stops as today, with the last output. The plan steps and the fix steps both go through it.
3. src/cli/squad-local.ts:37, `RUNNER_FILES`: add 'runner-recover.mjs' in its alphabetical place; tests/squad-local.test.ts compares that list with the folder.

Tests, new file tests/squad-runner-recover.test.ts, with its own small fakes: red then green opens the pull request, and the second `steps` call got the leftovers; the rewritten task holds the failure, still ends with its `Files:` line, and has no closing fence tag taken from the failure; the same step red twice fails with the second output; two different steps, each red once, both recover; `red: null` fails after one call; a repair over the budget stops with the budget reason and runs nothing; a key in the failure does not reach the task.

Skills: tests
Files: src/cli/squad-local.ts, tools/squad/runner-recover.mjs+, tools/squad/runner-core.mjs, tests/squad-runner-recover.test.ts+
