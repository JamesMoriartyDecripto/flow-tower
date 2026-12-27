# 525-view 22c: phase, event and last words

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/app/trace/{store,keys,stats}.ts, src/app/trace/Details.tsx, tests/trace-store.test.ts, tests/trace-tabs.test.ts, tests/trace-stats.test.ts.
Verify: `run typecheck`, `run test` on tests/trace-store.test.ts, tests/trace-tabs.test.ts and tests/trace-stats.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): kept findings of the review.

1. In store.ts showPhase sets `event: undefined` together with the phase and the range: Details draws the open event before the phase, so today a click on a phase leaves the old event on screen. In tests/trace-store.test.ts the case "keeps the open event when a phase is clicked" says the opposite of what is wanted: turn it into "closes the open event when a phase is chosen". The F key ("Only the open phase", phaseOnly in keys.ts) keeps the event open: it sets the event again after showPhase. Home closes the event too. ↑ with no open phase does nothing: it no longer throws the filters away; ↑ on the first phase still gives the whole job.
2. In stats.ts the summary's last event and "Last word" go by the end of the events, not by their start.
3. Still to do, the only edit left: in Details.tsx, in the whole-job branch, move the line `{filtered}` from below `<Figures events={events} />` to above it, so "only N of M events" stands over the figures, so nobody reads them as the figures of the whole job.
4. Items 1, 2 and 4 are already in the files: run their tests, do not write them again. Tests for item 1 (each of the four) and item 2 (a long run that starts first and ends last).

Files: src/app/trace/Details.tsx, src/app/trace/store.ts (optional), src/app/trace/keys.ts (optional), src/app/trace/stats.ts (optional), tests/trace-store.test.ts (optional), tests/trace-stats.test.ts (optional), tests/trace-tabs.test.ts (optional)
