# 525-view 05b: what is in scope

Rules: English only; edit only the files named below; TypeScript strict, plain functions; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines.
Read src/app/trace/{store,time,view}.ts.
Verify: `run typecheck`, `run test` on tests/trace-selectors.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

1. New src/app/trace/selectors.ts, pure functions of that state: `axisOf`, `shownEvents` (range and tracks), `focusedEvents` (then picked and query; the query matches title, agent, files and step names, any case), `scopedPhases` (phases with only the focused events, empty ones dropped). Each keeps its last result while its inputs are the same objects, so a component can select it without looping.
2. Tests: range, tracks, pick and query together, a query with no match, the same reference from a selector called twice.

Files: src/app/trace/selectors.ts+, tests/trace-selectors.test.ts+
