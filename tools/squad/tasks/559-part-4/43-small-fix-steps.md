# 559-43: the kept findings become fix steps of at most three

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an existing case changes only where this task says so).
Read tools/squad/runner-judge.mjs lines 140-208, tools/squad/runner-quality.mjs lines 45-105, tests/squad-runner-judge.test.ts lines 130-232, tests/squad-runner-fix-scope.test.ts.
Reuse: `fixTask`, `fixPaths`, `insideRepo`, `fileOf`; `runFix(dir, tasks)` in runner-core.mjs already takes a list and repairs each step by itself.
Verify: `run typecheck`, then `run test` on each test file named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

Why: on #563 eight findings went into one step, and the coder ran out of time on it twice.

1. runner-judge.mjs: a new `fixTasks(allKept, { issue, round, supporting = {}, rules })`, where `supporting` maps a finding id to its extra files. It leaves out findings outside the repository, puts findings on the same file side by side (files in order of first appearance, findings in their given order), cuts the list into groups of at most 3, and calls `fixTask` for each group with only that group's supporting files. It returns null when no finding is inside the repository or when any group is refused, so an unsafe path still stops everything before a file is written.
2. `fixTask` takes an optional `part`: with it the name is `9<round>-review-fixes-<part>.md` and the title ends with `(round <round>, part <part>)`; without it nothing changes. `fixTasks` passes `part` (from 1) only when there is more than one group, so a round with up to three findings keeps the name `9<round>-review-fixes.md`.
3. runner-quality.mjs: `qualityRounds` uses `fixTasks` with `j.supporting`, writes all the tasks at once and passes them all to `runFix`. The checks before it (regular files, sensitive words, control paths) still cover every path of the round. The round counts as one.

Tests. In tests/squad-runner-judge.test.ts: seven findings on two files, mixed, give three tasks named -1, -2 and -3, no finding is lost or doubled, and the ones on one file are side by side; each `Files:` line has only its own group's files and supporting files; three findings give one task with the old name; one unsafe path in the last group gives null. In tests/squad-runner-fix-scope.test.ts: a round with four kept findings writes two tasks in one call and uses one fix round.

Skills: tests
Files: tools/squad/runner-judge.mjs, tools/squad/runner-quality.mjs, tests/squad-runner-judge.test.ts, tests/squad-runner-fix-scope.test.ts
