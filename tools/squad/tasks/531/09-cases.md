# 531 09: the browser cases, corrected

Rules: English only; edit only the files named below; TypeScript strict; no new comment. Every file under Files must change: do not finish before all points are done.
Read e2e/trace-data.ts lines 60-95, e2e/trace.spec.ts lines 240-285, tests/trace-replay.test.ts (the imports and the test about pick after a replay), src/app/trace/view.ts (phaseSpans). All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on tests/trace-replay.test.ts; `finish` with a `Known gaps:` line. steps.sh runs the full check after finish. You cannot run Playwright.
Skills: tests

Why (#531): the last step gave the demo runs a phase, which changes their titles and breaks four cases; and the range grip has no aria-valuenow.

1. e2e/trace-data.ts, demoJob: the five runs lose the `phase` option again, as they were. The phases of the job come from the roles and are still Plan, Build, Review 1 and Fix 1.
2. e2e/trace.spec.ts, the test about replaying a phase: at the end the middle of the slider stands within 3 px of the right edge of the first `.clip` (expect.poll on the boxes, as the event test does), in place of the comparison with the grip.
3. tests/trace-replay.test.ts: after a replay stopped inside the job, showPhase puts the line at the start of that phase, with a job of two phases made in the test.

Files: e2e/trace-data.ts, e2e/trace.spec.ts, tests/trace-replay.test.ts
