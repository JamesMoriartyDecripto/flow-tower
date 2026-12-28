# 559-02: the steps dep says which step is red and why, and can go on from its leftovers

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an existing case changes only where this task says so).
Read tools/squad/runner-deps.mjs, tools/squad/steps.sh, tools/squad/step-scope.mjs, tests/squad-runner-deps.test.ts.
Reuse: `statusPaths` (step-scope.mjs:97) already parses `git status -z`; `git` and `stage` inside `makeDeps`; `lastLines` (runner-rules.mjs).
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

`steps()` answers `{ ok, tail, commit }`, so the runner cannot repair a red step: it does not know which one it was. steps.sh prints `RED after step <name>: <why>` as its last RED line once the coder has run, and `RED before step` or `RED: ` when it has not. When the check failed, the line is `RED after step <name>: see <folder>/check-<name>.log`.

1. step-scope.mjs: split the parsing out of `statusPaths` as an exported pure function `pathsOfStatus(out)`, which `statusPaths` calls.
2. runner-deps.mjs, `steps(path, dir, issue, adopt = [])`: the result gains `red`, which is `null`, or `{ step, failure }` when the last line that starts with `RED` is `RED after step <name>: …`. `failure` is that line, and, when it names a check log, the last 60 lines of that log. Read the log only when its file name is `check-<name>.log` for that same step and its folder's name starts with `squad-<issue number>-`: the coder's own output is in the same text, so another path is ignored. A log that cannot be read adds nothing. `adopt`, when not empty, goes to steps.sh as `SQUAD_ADOPT`, joined with commas; with an empty one the variable is not set, not even when the runner's own environment has it.
3. runner-deps.mjs, two new deps. `leftovers(path)` gives the changed paths of the worktree (`git status --porcelain=v1 -z --untracked-files=all` through `git`), without those under tools/squad/tasks/ and without a name that holds a comma. `discard(path)` runs `git reset --hard HEAD`, then `git clean -fd`, in the worktree; a failure throws through `must`. It keeps ignored files, so node_modules stays.

Tests, new file tests/squad-runner-steps.test.ts, with a fake `stage` and `exec` as in squad-runner-deps.test.ts: a red check gives the step, the line and the end of a real log file made in the test; a `RED after` line printed by the coder before the real last one is not used; a log path outside a `squad-<n>-` folder is not read; `RED before step` and `RED: bad squad config` give `red: null`; a green run gives `red: null`; `adopt` reaches the environment, and an empty one leaves no SQUAD_ADOPT; `leftovers` leaves out the task folder and a name with a comma; `discard` runs reset before clean, and never passes -x.

Skills: tests
Files: tools/squad/step-scope.mjs, tools/squad/runner-deps.mjs, tests/squad-runner-steps.test.ts+
