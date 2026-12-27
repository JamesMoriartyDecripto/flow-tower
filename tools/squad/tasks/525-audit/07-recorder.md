# 525-audit 07: records that say what happened

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components, plain .mjs in tools/squad; no comment but the kinds the style rules keep; no lint or type suppression; every file under 400 lines; the zustand state is never mutated. Every new test must fail on the code as it is now: write it first, see it red, then fix.
Read tools/squad/{trace,trace-store,run,runner-deps,decide}.mjs, tests/squad-trace.test.ts, tests/squad-trace-run.test.ts, tests/squad-trace-steps.test.ts, tests/squad-runner-deps.test.ts.
Verify: `run typecheck`, `run test` on those four test files; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): an audit proved these with a fake model and a scratch user folder.

1. trace.mjs tracingOn: `"tracing": true, // note` before the closing brace is read as off, because the comma is looked at before the comment is gone. Drop the comments first, then the trailing commas, strings untouched. tailOf redacts the text before it cuts it, so a key across the cut is hidden.
2. run.mjs: an answer that fails while its body is read (r.json()) records an error call too, in the loop and in the single request; behaviour of the run does not change. A call without usage.cost makes the run's cost unknown (the costUnknown flag that batch runs use) and never 0. A tool result that starts with "unknown tool" or "grep failed" is recorded as an error.
3. runner-deps.mjs decide: the data of each decision carries `who: "script"`, because no person took it. trace-store.mjs: busy_timeout is 2000; `seen` of a text never goes back (max of the two).
4. Tests: one per point. The runs of squad-trace-run.test.ts and squad-trace-steps.test.ts set FLOW_TOWER_URL to http://127.0.0.1:1, so they never send events to a live viewer; squad-trace-steps asserts that the row of a step's run has the step as its phase.

Files: tools/squad/trace.mjs, tools/squad/trace-store.mjs, tools/squad/run.mjs, tools/squad/runner-deps.mjs, tests/squad-trace.test.ts (optional), tests/squad-trace-run.test.ts (optional), tests/squad-trace-steps.test.ts (optional), tests/squad-runner-deps.test.ts (optional), tests/squad-trace-store.test.ts (optional)
