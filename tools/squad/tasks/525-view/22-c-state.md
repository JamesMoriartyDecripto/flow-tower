# 525-view 22c: phase, event and last words

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/app/trace/{store,keys,stats}.ts, src/app/trace/Details.tsx, tests/trace-store.test.ts, tests/trace-tabs.test.ts, tests/trace-stats.test.ts.
Verify: `run typecheck`, `run test` on tests/trace-store.test.ts, tests/trace-tabs.test.ts and tests/trace-stats.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): kept findings of the review.

1. showPhase closes the open event, so a click on a phase shows that phase and not the event that was open. The F key ("Only the open phase") keeps the event open. Home closes the event too. ↑ with no open phase does nothing: it no longer throws the filters away; ↑ on the first phase still gives the whole job.
2. In stats.ts the summary's last event and "Last word" go by the end of the events, not by their start.
3. In Details.tsx the line "only N of M events" stands above the figures, so nobody reads them as the figures of the whole job.
4. Tests for item 1 (each of the four) and item 2 (a long run that starts first and ends last).

Files: src/app/trace/store.ts, src/app/trace/keys.ts, src/app/trace/stats.ts, src/app/trace/Details.tsx, tests/trace-store.test.ts, tests/trace-stats.test.ts, tests/trace-tabs.test.ts (optional)
