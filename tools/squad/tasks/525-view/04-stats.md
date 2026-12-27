# 525-view 04: every number and remark, by code

Rules: English only; edit only the files named below; TypeScript strict, plain functions; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines.
Read src/core/trace.ts, src/app/trace/{time,view}.ts and prototypes/run-trace/src/stats.js (the behaviour to port with readable names).
Verify: `run typecheck`, `run test` on tests/trace-stats.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

1. New src/app/trace/stats.ts: `costOf`, `busy` (parallel runs count once), `span`, `checkFate`, `toneCounts`, `longestPause`, `remarks(phases)` returning `{ text, events }[]`, `summary(job)` returning sentences, `outcomes(events)` counting findings by fixed, dropped, postponed and unknown.
   Two changes from the prototype: a run with an unknown cost is counted in a remark ("2 runs have an unknown cost: the total is a minimum.") and never as zero in silence; the last sentence of summary says how the objections ended ("Of 14 objections, 9 were fixed, 4 dropped, 1 has no recorded outcome."), and nothing when there were none.
   Division by a zero cost or a zero time gives no remark.
2. Tests: each remark fires and stays silent at its limit, singular and plural, an empty list, one event, all costs unknown.

Files: src/app/trace/stats.ts+, tests/trace-stats.test.ts+
