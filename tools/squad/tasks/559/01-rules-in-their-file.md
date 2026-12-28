# 559-01: the runner's text and path rules live in their own file

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an existing case changes only where this task says so).
Read tools/squad/runner-core.mjs, tests/squad-runner-fix-paths.test.ts, tests/squad-runner-core.test.ts (imports only).
Reuse: everything here exists; this step moves code and changes none.
Verify: `run typecheck`, then `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

runner-core.mjs is 370 lines and the next steps add to it. The rules that read text and paths, and call no dep, move out.

1. New file tools/squad/runner-rules.mjs: move there from runner-core.mjs, unchanged and with their comments, `SENSITIVE`, `CONTROL_FILE`, `CONTROL_SAMPLES`, `controlEntry`, `isNotRegular`, `lastLines`, `SECRETS`, `LOCAL_PATHS` and `scrub`. Export what runner-core.mjs or a test uses. runner-core.mjs imports them and re-exports nothing.
2. The two tests that import `controlEntry` and `scrub` import them from runner-rules.mjs. No case changes.

Files: tools/squad/runner-rules.mjs+, tools/squad/runner-core.mjs, tests/squad-runner-core.test.ts, tests/squad-runner-fix-paths.test.ts
