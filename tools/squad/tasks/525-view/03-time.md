# 525-view 03: time axis, tracks and floors

Rules: English only; edit only the files named below; TypeScript strict, plain functions; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines.
Read src/core/trace.ts and prototypes/run-trace/src/{time,model}.js, and lines 8-22 of prototypes/run-trace/src/timeline.js. They are the behaviour to port, with readable names; do not import them.
Verify: `run typecheck`, `run test` on tests/trace-time.test.ts and tests/trace-view.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

1. New src/app/trace/time.ts: `axis(events, compress)` returning `{ gaps, width, x(t), t(x) }` with x from 0 to 1 (idle time over 10 minutes becomes a short labelled gap when compress is true), `duration(ms)`, `clock(t)`, `usd(cost)` ('unknown' when undefined). No events: x is 0 and nothing throws.
2. New src/app/trace/view.ts: `toneOf(step)` ('fail' when it failed), `toolsOf(event)`, `tracksOf(events)` (agent or who; person first, known roles in the prototype's order, script last), `rowsOf(events)` (overlapping events on up to four rows), `phaseSpans(job, axis)`, `floorsOf(job, metric)` with metric actions, cost, time or tokens: floors of nodes with x, z, edges and a stack, as timeFloors does, including its grouping of script or person events in a row, and `isProblem(event)` (failed, verdict changes, or a high finding).
3. Tests for each, among them: x and t are inverse outside gaps; a gap is short with compress and to scale without; two overlapping runs take two rows; a fifth overlap shares the last row; ten nodes wrap to a second line; the largest run has 24 cells for cost.

Files: src/app/trace/time.ts+, src/app/trace/view.ts+, tests/trace-time.test.ts+, tests/trace-view.test.ts+
