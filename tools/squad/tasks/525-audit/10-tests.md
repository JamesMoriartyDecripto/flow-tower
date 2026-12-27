# 525-audit 10: tests that turn red

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components, plain .mjs in tools/squad; no comment but the kinds the style rules keep; no lint or type suppression; every file under 400 lines; the zustand state is never mutated.
Read tools/squad/{run,trace,trace-store}.mjs, src/app/trace/{store,keys,laneHands,barModel}.ts, src/core/{trace-file,trace-job}.ts, tests/squad-trace.test.ts, tests/squad-trace-run.test.ts, tests/squad-trace-store.test.ts, tests/squad-trace-steps.test.ts, tests/trace-tabs.test.ts, tests/trace-store.test.ts, tests/trace-drag.test.ts, tests/trace-file.test.ts, tests/trace-job.test.ts.
Verify: `run typecheck`, `run test` on each test file you change; for each new test, break the line of code it covers, see it red, and put the line back; `finish` with the list of breaks and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): of 81 faults put in the code on purpose, the tests saw 25. Product code does not change in this step.

1. Recorder: an answer whose body cannot be read leaves an error call; a call without a cost leaves the run's cost null; `grep failed` is an error tool; a private key across the cut of the log is hidden; `seen` of a text does not go back; the run row of a step has the step as its phase.
2. Store and keys: a slow open answered after openFile and after showOpened changes nothing; every key of the table in keys.ts does its action, Esc clears the filters last; idsIn returns the ids of the events under a box, and sweepBox gives the same box in each of the four directions; laneRows keeps the order of the tracks and puts two events that overlap on two rows.
3. Core: a file that unpacks to more than the limit is refused; a tester run is a review; a plan role after work is work; a failed edit is not among the edited files.

Files: tests/squad-trace.test.ts (optional), tests/squad-trace-run.test.ts, tests/squad-trace-store.test.ts, tests/squad-trace-steps.test.ts, tests/trace-tabs.test.ts, tests/trace-store.test.ts, tests/trace-drag.test.ts, tests/trace-file.test.ts, tests/trace-job.test.ts, tests/trace-bar.test.ts (optional), tests/trace-run.test.ts (optional)
