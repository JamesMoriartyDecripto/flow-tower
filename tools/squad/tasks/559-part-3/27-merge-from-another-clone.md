# 559-27: the merged-branch test must fail without the fetch

Rules: English only; edit only the file named below; no comment but the kinds the style rules keep; no lint or type suppression.
Read tests/squad-runner-resume.test.ts (lines 95 to 190).
Verify: `run test tests/squad-runner-resume.test.ts`; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

The case where the kept branch's only commit is merged into `main` on the origin passes with and without the fetch in `worktree`: pushing to the origin from the kept folder updates that repository's own `origin/main`, so it is never stale.

1. The merge comes from the other clone instead: `seed` pulls the commit from the kept folder (`git pull -q <path> squad/7-fix-the-thing`) and pushes it to `main` on the origin.
2. Before `worktree` is called, assert that `git rev-list --count origin/main..HEAD` in the kept folder answers `1`: the local `origin/main` is stale. That line proves the case is the one meant.

Files: tests/squad-runner-resume.test.ts
