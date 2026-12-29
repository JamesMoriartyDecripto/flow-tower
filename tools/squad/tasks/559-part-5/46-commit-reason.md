# 559-46: the coder gets the reason a commit was refused

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases).
Read tools/squad/runner-deps.mjs lines 15-95 and 190-205, tools/squad/steps.sh lines 145-155, tests/squad-runner-steps.test.ts.
Reuse: `lastLines` (runner-rules.mjs), `setup` in tests/squad-runner-steps.test.ts.
Verify: `run typecheck`, then `run test tests/squad-runner-steps.test.ts`; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

steps.sh prints `RED after step <step>: commit failed`, and git and the project's commit hooks print why on stderr. The runner joins stdout and stderr, so that text stands after the RED line. `redOf` returns only the RED line, and the coder repairs a step without knowing what was refused.

1. In `redOf`, when the reason is `commit failed`, the failure is the RED line followed by the last 20 lines of what stands after it in the output, without empty lines at the end. Every other reason works as now.

Tests: the stdout ends with the RED line of a refused commit and the stderr holds two lines of a hook, so `r.red.failure` holds the RED line and both; with nothing after the RED line the failure is the RED line alone; another reason with text after it is unchanged.

Skills: tests
Files: tools/squad/runner-deps.mjs, tests/squad-runner-steps.test.ts
