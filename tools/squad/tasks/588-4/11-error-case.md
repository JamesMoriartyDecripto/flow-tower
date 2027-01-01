# 588-4 11: a test for a Pi request that ended with an error

Rules: English only; edit only the file named in `Files:`; invented texts; append, change no existing case.
Read tests/pi-log.test.ts, src/core/pi-log.ts (`FAILED_REASONS`, `addRequest`, `toTurn`).
Reuse: the line helpers already in tests/pi-log.test.ts.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#588): step 10 covered `aborted` and left `error` without a case.

1. Append two cases: a last request with `stopReason: 'error'` and zero usage has `failed: true`, undefined tokens, and its turn is `stopped` and not finished; a request with `error` followed by one that stops well leaves the turn finished, not stopped, with the first still `failed`.

Files: tests/pi-log.test.ts
