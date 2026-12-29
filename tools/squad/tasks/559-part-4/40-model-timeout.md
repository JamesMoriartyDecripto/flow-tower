# 559-40: a model call that runs out of time while its answer is read is asked again

Rules: English only; never touch secret files; edit only the files named below; no comment but the kinds the style rules keep; no lint or type suppression; files under ~400 lines; never rewrite or empty an existing test file (append new cases; an existing case changes only where this task says so).
Read tools/squad/run.mjs lines 445-475, tools/squad/oneshot.mjs lines 1-15, tests/squad-trace-run.test.ts.
Reuse: `ONESHOT_TIMEOUT_MS` (oneshot.mjs), `traceCall`, `errorText` and `httpFailure` in run.mjs.
Verify: `run typecheck`, then `run test` on each test file named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after.

Why: on #563 a call crashed the whole run twice. The time limit fired while the answer was read (`r.json()`), which the retry around `fetch` does not cover, and 180 seconds do not fit an answer of 64000 tokens.

1. run.mjs, the tool loop: one attempt is the request and the reading of its answer. `ask` does the `fetch` and, when the response is ok, `await r.json()`; it returns the response and the parsed answer. A throw from either one is recorded once with `traceCall(callStart, 'error', ...)` and thrown again. The existing single retry then covers both. A second throw ends the run as today.
2. A response that is not ok behaves exactly as today: no retry, `httpFailure`, `http-error`, exit 1.
3. The loop's time limit is `ONESHOT_TIMEOUT_MS` instead of `180_000`. Rename the constant to `MODEL_TIMEOUT_MS` in every file that uses it, since both request modes now share it, and correct the sentence above it. The emitted line says `step N: the call failed, retrying` instead of `no answer in 3 min, retrying`.

Test, in tests/squad-trace-run.test.ts: a new mock mode where the first response is ok but its `json()` rejects with a `TimeoutError` DOMException and the second answers normally. The run exits 0, two requests were made, and the trace has one `call` event with status `error` and one `ok`. A second case where every `json()` rejects: exactly two requests, a non-zero exit. The first case must fail on the code before this step.

Continue the edits already in the working tree, which are right. One thing is left. An answer that is not JSON is usually a cut one, so it is retried too: the existing case `an answer that is not JSON leaves its call event with status error` now expects two `call` events, both with status `error`, and its name says so. Change nothing else.

Skills: tests
Files: tools/squad/run.mjs, tools/squad/oneshot.mjs, tests/squad-trace-run.test.ts
