# 559-25: two projects with the same issue number keep their own run record

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases).
Read tools/squad/runner-deps.mjs, tests/squad-runner-resume.test.ts.
Verify: `run typecheck`, then `run test tests/squad-runner-resume.test.ts`; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

1. The user folder is shared by every project the runner works on, so the record is `<home>/squad-runner/state/<project>-<n>.json`, with `<project>` from `projectOf(repo)`, already imported there, any character outside `A-Za-z0-9._-` replaced by `-`.
2. The comment over the record functions says it lives beside the worktrees: it lives in the user folder. Correct it.

Test: two `makeDeps` with the same home and two repo folders of different names: the same issue number saved by both gives each its own record, and `clearRun` of one leaves the other.

Skills: tests
Files: tools/squad/runner-deps.mjs, tests/squad-runner-resume.test.ts
