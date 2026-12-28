# 559-10: the check log is found when TMPDIR ends with a slash

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases).
Read tools/squad/runner-deps.mjs (`redOf`), tests/squad-runner-steps.test.ts.
Reuse: `resolve` from node:path.
Verify: `run typecheck`, then `run test` on the test file named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

On macOS TMPDIR ends with "/", so steps.sh prints `<tmp>//squad-7-x/check-a.log`. `dirname(dirname(log))` is then `<tmp>/`, `tmpdir()` is `<tmp>`, and the log is never read: the coder repairs the step without its failure.

1. runner-deps.mjs, `redOf`: normalize the printed path with `resolve` before the checks and the read. The printed line in `failure` stays as it is.

Test, in tests/squad-runner-steps.test.ts: a real log in a mkdtemp folder directly in tmpdir(), printed with a double slash after the temp folder, gives its last lines.

Skills: tests
Files: tools/squad/runner-deps.mjs, tests/squad-runner-steps.test.ts
