# 559-09: what the review of part 1 found

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an existing case changes only where this task says so).
Read tools/squad/runner-core.mjs, tools/squad/runner-deps.mjs (`redOf`), tools/squad/runner-recover.mjs, tools/squad/runner-judge.mjs (`fixTask`), tools/squad/runner-plan.mjs (`VERIFY`), tools/squad/runner-rules.mjs (`isNotRegular`), tests/squad-runner-steps.test.ts, tests/squad-runner-recover.test.ts.
Reuse: `isNotRegular` (runner-rules.mjs), `run.guard`, `VERIFY` (runner-plan.mjs:7), `tmpdir` from node:os.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

1. runner-core.mjs, `verify`: the first HOLD calls `run.guard()` before it posts the comment and writes the fix task, since the verifier run before it may have used up the budget or the time.
2. runner-deps.mjs, `redOf`: the check log is read only when its folder is directly inside `tmpdir()` (steps.sh makes it there) and the file is a regular one (`isNotRegular`, which uses lstat, so a link is refused), besides the two name checks of today.
3. The line `Verify: ...` of a task is written in runner-plan.mjs:7, runner-judge.mjs:175 and runner-recover.mjs:38. Keep one, exported from runner-judge.mjs as `VERIFY`, which the other two import.
4. Comments of this branch that only say again what our own code does go away: in runner-core.mjs those above `remainingPart`, `verdictOf`, `askVerifier`, `holdFiles`, `verify`, the `replan` closure and the `verify` call; in runner-deps.mjs those above `taskFolder`, `adopt`, `leftovers`, `changed` and `redOf`. `discard` keeps one line: squad init ignores the task files, so git clean keeps them. Comments that were on main stay.

Tests. In tests/squad-runner-recover.test.ts: a HOLD when the spend is over the cap after the verifier's run stops with the budget reason, with no fix task. In tests/squad-runner-steps.test.ts: a `check-<step>.log` that is a symbolic link to another file adds nothing, and neither does one in a `squad-<n>-` folder that is not directly inside the temp folder; an existing case that puts its log deeper moves it into a folder made with mkdtemp directly in tmpdir().

Skills: tests
Files: tools/squad/runner-core.mjs, tools/squad/runner-deps.mjs, tools/squad/runner-recover.mjs, tools/squad/runner-judge.mjs, tools/squad/runner-plan.mjs, tests/squad-runner-recover.test.ts, tests/squad-runner-steps.test.ts
