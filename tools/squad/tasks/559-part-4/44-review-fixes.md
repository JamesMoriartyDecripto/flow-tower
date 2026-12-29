# 559-44: what the review of the pull request found

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an existing case changes only where this task says so).
Read tools/squad/runner-gh-patient.mjs, tests/squad-runner-gh-patient.test.ts, tools/squad/runner-judge.mjs lines 1-5.
Reuse: `retry`, `post` and the fakes in tests/squad-runner-gh-patient.test.ts.
Verify: `run typecheck`, then `run test` on each test file named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

1. runner-gh-patient.mjs: comments that stay refused after every wait must not stop the end of an issue. Today `done` and `release` throw there, so a finished issue ends as failed. One helper posts the queue with `retry` and, when it still fails, logs `the comments of #N were not posted: ...` as `fail` does now; `fail`, `done` and `release` all use it, then swap their labels with `retry`. The comments stay queued.
2. Same file, `isRefusal`: also true for `connection reset`, `timeout` and `EOF`, whatever the case, since `gh` prints those when a connection drops halfway.
3. Same file: the comments above `post` and `end` go, and the header of the file is one line that says what the module is; what callers need to know is in the doc comment of `patientGh`.
4. runner-judge.mjs, the header comment: the kept findings become fix steps of at most three, not one fix step.

Tests, in tests/squad-runner-gh-patient.test.ts: `done` and `release` each swap their labels once when every comment stays refused, and do not throw; `isRefusal` is true for `read tcp 1.2.3.4: connection reset by peer`, `net/http: TLS handshake timeout` and `unexpected EOF`. The `done` case must fail on the code before this step.

Continue the edits already in the working tree: items 1 to 3 are done and right, leave them. Three things are left.
- runner-judge.mjs, the header: "at most three fix steps" is wrong. The number of steps has no limit; each step holds at most three findings. Write "turns the kept ones into fix steps of at most three findings each" and keep the lines under 120 characters.
- tests/export.test.ts, the case `draws every node and edge of one layer, or of the whole tower stacked or as a map`: give it `{ timeout: 30_000 }`. It passes alone and ran out of the default 5 seconds on a busy computer.
- tests/squad-runner-cli.test.ts, the case `keeps at most the last 64 MB of stdout`: its limit goes from 20000 to 60_000, for the same reason.

Skills: tests
Files: tools/squad/runner-gh-patient.mjs, tools/squad/runner-judge.mjs, tests/squad-runner-gh-patient.test.ts, tests/export.test.ts, tests/squad-runner-cli.test.ts
