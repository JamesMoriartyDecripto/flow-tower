# 525-audit 13: the local-only rule where the tests see it

Rules: English only; edit only the files named below; TypeScript strict; no comment but the kinds the style rules keep; no lint or type suppression.
Read src/server/traces.ts, src/server/plugin.ts lines 160-180, isRemote in src/server/auth.ts, tests/traces-route.test.ts, tests/trace-time.test.ts, tests/trace-run.test.ts, src/app/trace/time.ts lines 25-95.
Verify: `run typecheck`, `run test` on the three test files; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): four faults put in the code on purpose were not seen by any test.

1. tracesHandler takes only the path of the store: it calls isRemote(req, { hub: true }) itself, and the `remote` option goes from traces.ts and plugin.ts. The tests of refused and accepted requests use requests with real headers and a socket address instead of a stub: a loopback request is served; one with another machine's address, one with X-Forwarded-For of another machine and one with a Host that is not loopback are refused with 403.
2. trace-time: axis of two events that start and end at the same instant does not throw, gives 0 for that instant, and gives the instant back for 0 and for 1. The test must fail when the line `if (length === 0)` of axis is taken away; if that line is not needed, take it away instead and say so.
3. trace-run: findings with severity "medium", "Med", "low", "critical", "P0" and none give medium, medium, low, high, high, high.

Files: src/server/traces.ts, src/server/plugin.ts, tests/traces-route.test.ts, tests/trace-time.test.ts (optional), tests/trace-run.test.ts, src/app/trace/time.ts (optional)
