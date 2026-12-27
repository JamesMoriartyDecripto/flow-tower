# 525-view 08c: replay, search and what is shown

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/app/trace/TimeBar.tsx, src/app/trace/{store,selectors,view}.ts.
Verify: `run typecheck`, `run test` on tests/trace-replay.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

1. A row of buttons over the bar: Replay or Pause, the speed (1, 2, 4, 0.5), previous and next event, Next problem with their number, Whole job (disabled when nothing narrows the view), a search field, and a line "Showing: …" that names every filter that is on. Replay moves the head from the start of the range to its end in about 30 seconds at speed 1 and stops there; with reduced motion it steps event by event.
2. src/app/trace/replay.ts holds the timing as pure functions (`headAfter`, `filtersText`), with tests at the end of the range and with every filter on.

Files: src/app/trace/BarControls.tsx+, src/app/trace/replay.ts+, src/app/trace/TimeBar.tsx (optional), src/app/trace/trace.css (optional), tests/trace-replay.test.ts+
