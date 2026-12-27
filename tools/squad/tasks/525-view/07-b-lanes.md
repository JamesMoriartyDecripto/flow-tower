# 525-view 07b: the lanes of the time bar

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/app/trace/{store,selectors,barModel,tones,view}.ts, src/app/trace/TraceSpace.tsx, prototypes/run-trace/src/timeline.js lines 22-84, the rules for #lanes in prototypes/run-trace/src/style.css.
Verify: `run typecheck`, `run test` on tests/trace-bar.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

1. New src/app/trace/Lanes.tsx: a ruler and one lane per track over the visible range. An event is a button inside its lane: its strip of tones when wider than 46 px, its title when wider than 90 px, a red border when it failed, aria-label with title, agent and duration. Gaps are hatched and labelled with their length. A click on an event calls openEvent, on a track name toggleTrack (Shift: only this one). The lanes scroll when they do not fit; names and ruler stay in sight.
2. New src/app/trace/trace.css, imported by TraceSpace.tsx, which shows Lanes in a section `trace-time` at the bottom of both spaces.

Files: src/app/trace/Lanes.tsx+, src/app/trace/trace.css+, src/app/trace/TraceSpace.tsx (optional)
