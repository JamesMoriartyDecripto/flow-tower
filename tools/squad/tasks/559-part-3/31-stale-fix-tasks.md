# 559-31: a resumed run does not run old fix tasks

Rules: English only; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; never rewrite or empty an existing test file (append new cases).
Read tools/squad/runner-deps.mjs (`worktree`, `saveRun`, `discard`), tools/squad/runner-recover.mjs (`issueKey`), tools/squad/runner-rules.mjs (`workTitle`), tests/squad-runner-resume.test.ts.
Verify: `run typecheck`, then `run test` on tests/squad-runner-resume.test.ts and tests/squad-runner-steps.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

1. `worktree`, when it resumes: a fix task whose step went red (`91-review-fixes.md`, `99-verifier-fixes.md`) is still in the task folder in a project that ignores task files, because `git clean -fd` keeps ignored files. `steps.sh` would run it before the review. After `discard`, remove the ignored files of that issue's task folder only: `git clean -fdX -- tools/squad/tasks/<n>` in the worktree, through `must`. The call goes in `worktree`, on the resume path, never in `discard`: a replan uses `discard` too and must keep the other task files (tests/squad-runner-steps.test.ts). Other ignored files, such as `node_modules`, stay.
2. `issueKey` hashes `workTitle(issue)` and the body: the `bug` label changes the commit titles by which `steps.sh` knows a finished step, so it must start over too.
3. Delete two comments that explain our own code: the one over the record functions in runner-deps.mjs (`The run record lives in the user folder...`) and the one over `reviewerSetup` in the test file.

Tests, appended, with a real temporary git repository (with a timeout):
- a kept worktree whose `.gitignore`, committed, ignores `tools/squad/tasks/` and `deps/`: `worktree(issue, true)` resumes, `tools/squad/tasks/7/91-review-fixes.md` is gone and `deps/x.txt` is still there;
- `issueKey` differs when the only change is the `bug` label on a title with no type, and is the same when an unrelated label is added.

Skills: tests
Files: tools/squad/runner-deps.mjs, tools/squad/runner-recover.mjs, tests/squad-runner-resume.test.ts
