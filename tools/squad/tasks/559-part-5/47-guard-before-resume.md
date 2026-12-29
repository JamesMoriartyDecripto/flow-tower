# 559-47: the limits are checked before a resumed fix round

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; never rewrite or empty an existing test file (append new cases).
Read tools/squad/runner-quality.mjs lines 40-65 and tests/squad-runner-pending-fix.test.ts.
Verify: `run typecheck`, then `run test tests/squad-runner-pending-fix.test.ts`; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

1. runner-quality.mjs: `qualityRounds` calls `await run.guard()` before it runs a pending fix, as it does before every review.
2. The comment above `runPendingFix` goes, and so does the comment above `fakes` in the test file: the names say it.

Tests: with a pending fix and a guard that throws, no fix step runs and the pending fix stays in the state.

Skills: tests
Files: tools/squad/runner-quality.mjs, tests/squad-runner-pending-fix.test.ts
