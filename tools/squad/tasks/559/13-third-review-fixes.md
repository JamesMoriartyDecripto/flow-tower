# 559-13: what the third review of part 1 found

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an existing case changes only where this task says so).
Read tools/squad/runner-quality.mjs, tools/squad/runner-rules.mjs, tests/squad-runner-recover.test.ts.
Reuse: nothing new is needed.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

1. runner-quality.mjs, `qualityRounds`: it no longer empties `state.open`. A second call, after a verifier HOLD, adds its open findings to those already there, and one with the same file and the same text is not added again. Today a finding left open before the HOLD disappears from the pull request when the second review does not raise it again. The comment above the function follows.
2. runner-rules.mjs: the unused import of `env` and the header comment of the file go.

Test, in tests/squad-runner-recover.test.ts: with the fix rounds used up, a finding kept open before the HOLD is in the pull request body after a second review that finds nothing; when the second review raises the same one, the body lists it once.

Skills: tests
Files: tools/squad/runner-quality.mjs, tools/squad/runner-rules.mjs, tests/squad-runner-recover.test.ts
