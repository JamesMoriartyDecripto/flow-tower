# 525-view 23: back from a replay

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines.
Read src/app/trace/{keys,store,replay}.ts, src/app/trace/BarControls.tsx, tests/trace-tabs.test.ts, tests/trace-store.test.ts.
Verify: `run typecheck`, `run test` on tests/trace-tabs.test.ts, tests/trace-store.test.ts and tests/trace-replay.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): after a replay is paused the playhead stays in the middle and the events after it stay dark. Home and "Whole job" leave it there, and "Whole job" is disabled when nothing is filtered, so there is no way back.

1. The store gets one action `showWhole()`: whole range, no phase, no event, no hidden role, no picked event, no search, playhead at 1, not playing. keys.ts (Home, and ↑ on the first phase) and the button "Whole job" both call it, and their own copies of that state go away. The button is enabled when there is a filter or the playhead is not at 1.
2. Tests: after a paused replay Home gives head 1 and playing false; showWhole clears each of the fields above.

Files: src/app/trace/store.ts, src/app/trace/keys.ts, src/app/trace/BarControls.tsx, tests/trace-store.test.ts, tests/trace-tabs.test.ts (optional)
