# 525-view 09a: what happened, in words

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/core/trace.ts, src/app/trace/{store,selectors,stats,time,view}.ts, src/app/trace/TraceSpace.tsx, prototypes/run-trace/src/panels.js.
Verify: `run typecheck`, `run test` on tests/trace-words.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

1. New src/app/trace/Details.tsx, the left panel of the trace space (class `panel trace-detail`). With nothing open: the job's name, its figures (start to end, a model working, cost, runs, objections), summary(job) under "In short", then one button per phase with a line such as "3 runs · $0.021 · 5 objections · 1 failed". With a phase open: its line and its events as buttons. A trail "Whole job › Review 1" at the top goes back. When a filter is on, the figures say "only 12 of 69 events". A job that cannot load shows "The records of this job cannot be read." in the panel. When any run of the job is rebuilt, one line says "Rebuilt from logs: single calls have no time, long results are cut."
2. New src/app/trace/words.ts, pure: `phaseLine(events)`, `countOf(n, one, many)`, `outcomeLine(finding)`. tests/trace-words.test.ts for words.ts, singular, plural and zero.

Files: src/app/trace/Details.tsx+, src/app/trace/words.ts+, src/app/trace/TraceSpace.tsx (optional), src/app/trace/trace.css (optional), tests/trace-words.test.ts+
