# 470-01: squad init names the project after the main checkout, not a worktree folder

Rules: English only; edit only Files; preserve existing work; never rewrite or empty an existing test file, append cases. Write the minimum. Verify: run test on tests/squad-init.test.ts; finish with real checks and Known gaps. steps.sh runs the full check after finish: do not run it yourself.
Read src/cli/squad-detect.ts (baseBranch lines 111-125, detectConfig lines 132-158), tests/squad-init.test.ts (lines 95-130), tools/squad/run.mjs (MAIN, line 119: the same rule for the main checkout).

Why: `squad init .` inside a git worktree folder `wt-api-squad` of a repo `api` wrote `"tower": "wt-api-squad squad"` and named the tower so; the name must come from the repository.

1. In src/cli/squad-detect.ts add `function projectName(project: string): string`: run `git -C <project> rev-parse --git-common-dir` (spawnSync, as baseBranch does); on success return basename(dirname(resolve(project, <its trimmed stdout>))); on failure or empty output return basename(project). Comment why: in a worktree the folder is the worktree's, the shared git folder sits in the main checkout.
2. In detectConfig use `const folder = projectName(project);` instead of basename(project).
Append to tests/squad-init.test.ts: in a temp git repo folder named `api` with one commit, `git worktree add ../wt-api-squad`; detectConfig on the worktree gives tower 'api squad'; detectConfig on the repo itself still gives 'api squad'. Remove the worktree in the test's cleanup. Mark the test with an explicit { timeout: 20000 }.
Files: src/cli/squad-detect.ts, tests/squad-init.test.ts
