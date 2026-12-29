# 559-23: a stopped run is saved, and its worktree can be kept

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an existing case changes only where this task says so).
Read tools/squad/runner-deps.mjs, tests/squad-runner-resume.test.ts, tests/squad-runner-deps.test.ts (lines 1 to 135).
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

1. runner-deps.mjs gets three functions, returned by `makeDeps`: `saveRun(n, record)` writes `record` as JSON to `<home>/squad-runner/state/<n>.json`, through a temporary file in the same folder and a rename, so a stop in the middle never leaves half a file; `savedRun(n)` returns the object, or null when the file is missing or is not a JSON object; `clearRun(n)` removes it, and a missing file is fine. The record never goes in the worktree: the coder can edit that.
2. `worktree(issue, resume = false)` returns `{ path, branch, resumed }`. With `resume` true it keeps the folder when all of these hold: the folder exists; `git -C <path> rev-parse --abbrev-ref HEAD` answers the issue's branch; `git -C <path> rev-list --count origin/main..HEAD` answers more than 0. Then it runs `git reset --hard HEAD` and `git clean -fd` in it, skips fetch, worktree add and setup, and returns `resumed: true`. In every other case it does what it does today and returns `resumed: false`. A git call that fails in these checks means not resumable, never an error.

Tests, appended to tests/squad-runner-resume.test.ts:
- `saveRun` then `savedRun` gives the same record; a missing file and a file with broken JSON give null; `clearRun` twice does not throw, and `savedRun` is null after it.
- with a real temporary git repository that has an `origin/main` ref (each case with a timeout, git run with `execFileSync`): a kept worktree with one commit ahead and one uncommitted edit comes back with `resumed: true`, the commit still there and the edit gone; one with no commit ahead, and a call without `resume`, come back with `resumed: false` and no old commit.

Skills: tests
Files: tools/squad/runner-deps.mjs, tests/squad-runner-resume.test.ts
