# 525-view 07c: the whole job in one row

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/app/trace/{store,selectors,barModel,tones}.ts, src/app/trace/{TraceSpace,Lanes}.tsx, src/app/trace/trace.css, prototypes/run-trace/src/timeline.js lines 22-60.
Verify: `run typecheck`, `run test` on tests/trace-bar.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

1. New src/app/trace/TimeBar.tsx: the section `trace-time` with the job select (when there is more than one job), the visible dates, an overview row with one button per phase, a red mark per problem and the visible window over it, then Lanes. A phase name that does not fit is left to the title attribute. A click on a phase calls showPhase (Shift extends). TraceSpace shows TimeBar in place of Lanes.

Files: src/app/trace/TimeBar.tsx+, src/app/trace/trace.css (optional), src/app/trace/TraceSpace.tsx (optional)
