# 525-audit 14: one rule for a failed tool, and whose costs these are

Rules: English only; edit only the files named below; no comment; no lint or type suppression. Nothing else changes.
Read tools/squad/run.mjs lines 515-530, src/app/trace/AnalysisCost.tsx lines 75-100, tests/squad-trace-run.test.ts.
Verify: `run typecheck`, `run test` on the test file named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): a tool that answers "unknown tool" or "grep failed" is recorded as an error, but the live log line right under it still says ok. And a job opened from a teammate's file says its costs come from this machine.

1. run.mjs: the `emit('log', node, …)` line after `const failed = …` uses `failed` for both the ✗ and the status, instead of its own two startsWith tests.
2. AnalysisCost.tsx: the note of the card "What drove the cost?" starts with `From the recorded costs.` instead of `From this machine's ledger.`
3. No new test is needed: change one only if it checks the old words.

Files: tools/squad/run.mjs, src/app/trace/AnalysisCost.tsx, tests/squad-trace-run.test.ts (optional), tests/trace-charts.test.ts (optional)
