# 525-audit 10b: tests of the recorder

Rules: English only; edit only the files named below; append tests, never rewrite the ones there; no lint or type suppression. Product code does not change. Write from what is said below, do not search the repository.
Read tools/squad/{trace,trace-store}.mjs, tests/squad-trace-store.test.ts, tests/squad-trace-steps.test.ts, tests/squad-trace-run.test.ts.
Verify: `run typecheck`, `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): faults put in this code on purpose were not seen by any test.

1. squad-trace-store: a text stored at time 200 and again at time 100 keeps `seen` 200; stored again at 300 it has 300.
2. squad-trace-steps: the `add` command with an output file whose private key block starts before the cut of 40,000 characters stores no line of the key. The fake role run of a step writes a run row whose phase is the name of the step.
3. squad-trace-run: a fake model that answers 200 with a body that is not JSON leaves a call event with status error; an answer without usage.cost leaves cost NULL in the run row; with cost 0 it leaves 0.

Files: tests/squad-trace-store.test.ts, tests/squad-trace-steps.test.ts, tests/squad-trace-run.test.ts
