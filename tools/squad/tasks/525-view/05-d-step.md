# 525-view 05d: previous and next event, and one owner of the axis

Rules: English only; edit only the files named below; TypeScript strict, plain functions; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines.
Read src/app/trace/{store,selectors,view}.ts, tests/trace-store.test.ts, tests/trace-selectors.test.ts.
Verify: `run typecheck`, `run test` on tests/trace-store.test.ts and tests/trace-selectors.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

1. `step(direction)` opens the next or previous event, through openEvent, among the focused events (range, tracks, pick, query) in time order. With no event open, forward opens the first and back the last; at either end it stays. Today it only moves the playhead, and does nothing without one. nextProblem goes back to the first problem after the last one. Rewrite the tests of the old step.
2. eventsOf, trackOf and axisOf exist two or three times in store.ts, selectors.ts and view.ts: view.ts exports eventsOf and trackOf, selectors.ts exports axisOf, and the others import them.

Files: src/app/trace/store.ts, src/app/trace/selectors.ts (optional), src/app/trace/view.ts (optional), tests/trace-store.test.ts (optional), tests/trace-selectors.test.ts (optional)
