# 525-view 22a: a file that cannot break the page

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/core/{trace-file,trace-run,trace-job}.ts, src/app/trace/Share.tsx, tests/trace-file.test.ts, tests/trace-run.test.ts.
Verify: `run typecheck`, `run test` on tests/trace-file.test.ts, tests/trace-run.test.ts, tests/trace-job.test.ts and tests/trace-share.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): kept findings of the review and the security pass.

1. trace-file.ts: a job needs at least one phase and a phase at least one event (the time bar reads the first event of each phase); unpackJob sets each event's `phase` to the index of the phase that holds it; LIMIT.inflated is 100e6; packJob throws the "too large" message when its content or its file is over the limits, so nobody saves a file that cannot be opened. It exports `tooLarge(size: number): boolean` for the file limit. Tests: a phase without events and a job without phases are refused, an event that names another phase comes back with the right one.
2. Share.tsx: readTimeline refuses a file by `file.size` before it reads it. A successful save also resets `saving`: now the second save finds both buttons disabled and "Saving…".
3. trace-run.ts: the title of a decision event is "Objection fixed", "Objection dropped" or "Objection postponed" (its status) instead of the id of the finding, and its note is data.reason. trace-job.ts uses the string reader that trace-run.ts already has instead of its own textField.

Files: src/core/trace-file.ts, src/core/trace-run.ts, src/core/trace-job.ts, src/app/trace/Share.tsx, tests/trace-file.test.ts, tests/trace-run.test.ts, tests/trace-share.test.ts (optional)
