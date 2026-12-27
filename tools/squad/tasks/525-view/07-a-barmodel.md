# 525-view 07a: the sums behind the time bar

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/app/trace/{time,view,stats}.ts, prototypes/run-trace/src/timeline.js lines 22-84.
Verify: `run typecheck`, `run test` on tests/trace-bar.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

1. New src/app/trace/tones.ts: `TONE` for read, edit, check, fail, high, medium, low, measure.
2. New src/app/trace/barModel.ts, pure: `ticks(axis, range)` (round times, none in a gap, never closer than 6% of the width), `placed(axis, range, start, end)` (left and width as shares of the visible range, undefined when outside), `laneRows(events, tracks)`. Tests for each.

Files: src/app/trace/tones.ts+, src/app/trace/barModel.ts+, tests/trace-bar.test.ts+
