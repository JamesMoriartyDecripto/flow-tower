# 588-4 10: a request that failed does not hide the figures of its turn

Rules: English only; edit only the files named in `Files:`; TypeScript strict; plain functions; no comments beyond the one-line doc of an exported symbol; invented texts in the tests; change no existing expectation unless a request in it stopped with `error` or `aborted`.
Read src/core/session-log.ts, src/core/session-job.ts (`figureOf`, `requestRow`), src/core/pi-log.ts (`addRequest`, `toTurn`), tests/session-job.test.ts, tests/pi-log.test.ts.
Reuse: `figureOf` and `requestRow` are the only places to change in session-job.ts.
Verify: `run check`; `finish` with the output and a `Known gaps:` line.
Skills: tests

Why (#588): on real sessions of Pi, 24 turns have a request that ended with an error or was interrupted, for which Pi counts nothing. As a figure was summed only when every request has it, one such request hid the tokens and the cost of its whole turn. And its event said `ok`.

1. src/core/session-log.ts: `SessionRequest` gains `failed?: boolean`.
2. src/core/pi-log.ts: `failed: true` when the `stopReason` is `error` or `aborted`, else the key is undefined; `toTurn` uses it for `stopped`, so the two words are written once.
3. src/core/session-job.ts: `figureOf` leaves out the failed requests that do not have the figure; the sum still needs at least one request with it, and every request that did not fail must have it. A failed request that has the figure is summed. The event of a failed request has `status: 'error'`.
4. Append cases: a turn with two counted requests and a failed one without figures sums the two, tokens and cost; a request that did not fail and has no figure still leaves the sum undefined; a turn with only failed requests without figures has undefined figures; a failed request with tokens is summed; the event of a failed request says `error`.

Files: src/core/session-log.ts, src/core/pi-log.ts, src/core/session-job.ts, tests/session-job.test.ts, tests/pi-log.test.ts
