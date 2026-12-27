# 525-audit 10: tests that turn red

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components, plain .mjs in tools/squad; no comment but the kinds the style rules keep; no lint or type suppression; every file under 400 lines; the zustand state is never mutated.
Read tools/squad/{run,trace,trace-store}.mjs, src/app/trace/{store,keys,laneHands,barModel}.ts, src/core/{trace-file,trace-job}.ts, tests/squad-trace.test.ts, tests/squad-trace-run.test.ts, tests/squad-trace-store.test.ts, tests/squad-trace-steps.test.ts, tests/trace-tabs.test.ts, tests/trace-store.test.ts, tests/trace-drag.test.ts, tests/trace-file.test.ts, tests/trace-job.test.ts.
Verify: `run typecheck`, `run test` on each test file you change; for each new test, break the line of code it covers, see it red, and put the line back; `finish` with the list of breaks and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): of 81 faults put in the code on purpose, the tests saw 25. Product code does not change in this step.

1. This part is already in the files: check that the new tests pass, change nothing else unless one is red.

Files: tests/squad-trace-run.test.ts (optional), tests/trace-tabs.test.ts (optional), tests/trace-store.test.ts (optional), tests/trace-file.test.ts (optional), tests/trace-job.test.ts (optional)
