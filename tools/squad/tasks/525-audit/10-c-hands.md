# 525-audit 10c: tests of lanes, boxes and keys

Rules: English only; edit only the files named below; append tests, never rewrite the ones there; no lint or type suppression. Product code does not change. Write from what is said below, do not search the repository.
Read src/app/trace/{laneHands,barModel,keys,view}.ts, tests/trace-drag.test.ts, tests/trace-bar.test.ts, tests/trace-tabs.test.ts.
Verify: `run typecheck`, `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): faults put in this code on purpose were not seen by any test.

1. trace-drag: sweepBox gives the same box for a drag in each of the four directions. idsIn, with a stub root whose querySelectorAll returns elements with a data-id and a getBoundingClientRect, returns the ids that touch the box and not the others.
2. trace-bar: laneRows keeps the order of `tracks`, puts two events that overlap on two rows and two that follow each other on one.
3. trace-tabs: one table test with every key of keys.ts and the action it gives; runTraceAction for replay, rangeStart, rangeEnd, nextPhase; back closes the event, then the phase with the range, then the filters.

Files: tests/trace-drag.test.ts, tests/trace-bar.test.ts, tests/trace-tabs.test.ts
