# 534 12: each model call keeps its tokens and how it ended

Rules: English only; edit only the files named below; TypeScript strict; no new comment. Every new test must fail without the change. Every file under Files must change, except the ones marked optional: do not finish before all points are done.
Read src/core/trace.ts lines 1-25, src/core/trace-run.ts lines 1-45, src/core/trace-file.ts lines 30-60, tests/trace-run.test.ts lines 1-60, tests/trace-file.test.ts lines 1-60.
All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on the test files below; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#534): every recorded call has `promptTokens`, `cachedTokens`, `outputTokens` and `finishReason` in its data; the job drops them, so the page cannot say that an answer was cut or that the context grew.

1. trace.ts, TraceStep: optional `inputTokens`, `cachedTokens`, `outputTokens` (numbers) and `limited` (boolean: the model stopped because it reached its output limit).
2. trace-run.ts, stepOf: fills them from the data for a call; `limited` is true when finishReason is `length`, false for another text, undefined when it is not recorded. A tool step has none of them.
3. trace-file.ts, step: the same four, optional, so a timeline file carries them and an older file still opens. The version stays 2.
4. Tests: a call with each field, one without data, finishReason length and stop; a file written and read again keeps them; a step without them is still valid.

Files: src/core/trace.ts, src/core/trace-run.ts, src/core/trace-file.ts, tests/trace-run.test.ts, tests/trace-file.test.ts
