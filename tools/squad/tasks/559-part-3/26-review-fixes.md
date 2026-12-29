# 559-26: resume checks a fresh main, and the new comments go

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; never rewrite or empty an existing test file (append new cases).
Read tools/squad/runner-deps.mjs, tools/squad/runner-rules.mjs, tests/squad-runner-resume.test.ts. In tools/squad/runner-core.mjs only `prTitle` and `taskTitle`; in tests/squad-runner-core.test.ts only the lines around `The limit covers the whole title`.
Verify: `run typecheck`, then `run test` on the two test files; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

1. runner-deps.mjs, `worktree`: `git fetch origin main` runs first, once, on both paths, so `resumable` compares with today's main. A failed fetch throws `git fetch: ...` on both paths, as it does today on the fresh one, before any folder is touched.
2. Delete these comments, added on this branch, which repeat the code under them. Rename when a name must carry the meaning; no behaviour changes:
   - runner-core.mjs: the ones over `prTitle` and `taskTitle` (rename it `stepTitleOf`).
   - runner-deps.mjs: over `resumable`, `savedRun`, `reviewRole` and `quality`.
   - runner-rules.mjs: over `workTitle`.
   - tests/squad-runner-resume.test.ts: over the fakes and the helper that builds the repository.
   - tests/squad-runner-core.test.ts: `The limit covers the whole title, ...`.
   Every other comment stays.

Test, appended to tests/squad-runner-resume.test.ts, with a real temporary git repository that has a bare `origin` (with a timeout): the kept branch's only commit is merged into `main` on the origin after the last fetch, then `worktree(issue, true)` answers `resumed: false`.

Skills: tests
Files: tools/squad/runner-deps.mjs, tools/squad/runner-core.mjs, tools/squad/runner-rules.mjs, tests/squad-runner-resume.test.ts, tests/squad-runner-core.test.ts
