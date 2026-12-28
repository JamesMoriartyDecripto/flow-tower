# 559-11: what the second review of part 1 found

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases).
Read tools/squad/runner-core.mjs (`verify`, `runSteps`), tools/squad/runner-recover.mjs, tests/squad-runner-recover.test.ts.
Reuse: `SENSITIVE` as qualityRounds uses it, on the text and the file names together.
Verify: `run typecheck`, then `run test` on the test file named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

1. runner-core.mjs, `verify`: `SENSITIVE` is tested on the verdict's text and on the names of the fix's files, as in a review fix round. Today only the text is.
2. runner-core.mjs: the comment block above `runSteps` goes. runner-recover.mjs: the header comment goes; in the doc comments of `repairTask` and `holdTask` the bare `(#559)` goes, the rest stays.

Test, in tests/squad-runner-recover.test.ts: a HOLD with a harmless text, on a branch that changed `src/auth/login.ts`, stops with the sensitive reason and writes no fix task.

Skills: tests
Files: tools/squad/runner-core.mjs, tools/squad/runner-recover.mjs, tests/squad-runner-recover.test.ts
