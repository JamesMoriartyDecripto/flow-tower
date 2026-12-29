# 559-42: a refused GitHub call waits instead of stopping the issue

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an existing case changes only where this task says so).
Read tools/squad/runner-gh.mjs, tools/squad/runner.mjs lines 110-250, src/cli/squad-local.ts lines 25-50, tests/squad-runner-gh.test.ts.
Reuse: `makeGh` stays the only place that calls gh; `sleep` in runner.mjs is passed in.
Verify: `run typecheck`, then `run test` on each test file named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

Why: on #563 GitHub refused one comment, which only announced a second run of a step, and the runner failed the issue. The failure could not be reported either.

1. New file tools/squad/runner-gh-patient.mjs with `patientGh(gh, { sleep, log = console.error })`. It returns the functions of `gh`, with these ones async:
   - `isRefusal(error)`, exported: true when the message matches a rate limit (`rate limit`, `HTTP 429`), `HTTP 502`, `HTTP 503`, `HTTP 504`, or no connection (`error connecting`, `dial tcp`, `no such host`, `connection refused`, `ETIMEDOUT`), whatever the case. Any other error is final.
   - a call that is retried runs once, then again after each wait of 5 s, 30 s, 1 min, 2 min, 5 min, 10 min while `isRefusal` is true, with one `log` line per wait; the last refusal is thrown.
   - `comment(n, body)` never throws. The comment goes to the end of a queue, then the queue is posted in order, one attempt each. A refusal leaves that comment and the later ones queued and is logged. A final error is logged and that comment is dropped.
   - `claim(n)` and `draftPr(options)` are retried.
   - `done(n)` and `release(n)` first post the queue, retried, then do their label swap, retried.
   - `fail(n, reason)` queues the same text as `makeGh`'s `fail`, posts the queue, retried, then calls `markFailed(n)`, retried. A queue that still cannot be posted does not keep the label from being set.
   - `queue` and `issue` are passed through unchanged, so a bad start still fails at once.
2. runner.mjs, `buildDeps`: wraps `makeGh` with `patientGh`; it takes an optional `sleep` (default the real one). The signal handler keeps its own plain `makeGh`, which must stay synchronous.
3. src/cli/squad-local.ts: the new file joins the installed list, in order.

Tests, new file tests/squad-runner-gh-patient.test.ts, with a fake `gh` and a `sleep` that records its waits: a refused comment does not throw and is posted before the next one, in order; a final error drops only that comment; `claim` succeeds on the third attempt after waits of 5 s and 30 s; a 404 is not retried; `fail` posts the queued comments, then the reason, then sets the label; `fail` sets the label when comments stay refused; seven refusals in a row throw after the six waits. One case goes through `workIssue` with the harness style of tests/squad-runner-recover.test.ts: the comment that announces a repair is refused, and the issue still ends as `pr`.

Skills: tests
Files: tools/squad/runner-gh-patient.mjs+, tools/squad/runner.mjs, src/cli/squad-local.ts, tests/squad-runner-gh-patient.test.ts+, tests/squad-runner-deps.test.ts (optional), tests/squad-runner-cli.test.ts (optional)
