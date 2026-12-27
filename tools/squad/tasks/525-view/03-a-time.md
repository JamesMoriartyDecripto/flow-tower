# 525-view 03a: the time axis

Rules: English only; edit only the files named below; TypeScript strict, plain functions; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines.
Read src/core/trace.ts and prototypes/run-trace/src/time.js: the behaviour to port, with readable names; do not import it.
Verify: `run typecheck`, `run test` on tests/trace-time.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

1. New src/app/trace/time.ts: `axis(events, compress)` returning `{ gaps, width, x(t), t(x) }` with x from 0 to 1 (idle time over 10 minutes becomes a short labelled gap when compress is true), `duration(ms)`, `clock(t)`, `usd(cost)` ('unknown' when undefined). No events: x is 0 and nothing throws.
2. Tests: x and t are inverse outside gaps; a gap is short with compress and to scale without; one event; no events.

Files: src/app/trace/time.ts+, tests/trace-time.test.ts+
