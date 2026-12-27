# 530 05: a timeline file opens under its own tower

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; new files under 300 lines. Every new test must fail without the change.
Read src/core/trace-file.ts lines 80-135, src/app/trace/{opened,Share,scope,store}.ts or .tsx, src/app/hud/Settings.tsx where it opens a file, tests/trace-file.test.ts lines 1-60. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on the test files named below and on every tests/trace-*.test.ts and tests/voice-trace-*.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#530): a file does not say its tower, so it opens over whichever tower is on screen.

1. trace-file.ts: the job in a file has an optional `tower`, text of at most 200 characters, redacted like the rest. A file without it still opens.
2. New src/app/trace/openTimeline.ts, the one way to open a file, used by Share, Settings and the drop: read the file, find its tower with towerFor. On screen (belongs): openFile and Trace. In the library: keep the file as `pending` in the store, open that tower with towerPath and openPath; setScope then opens the pending file when it belongs, and goes to Trace. Nowhere: openFile with `alone: true`.
3. Store: `alone` is true while a file whose tower is not here is on screen. setScope to another tower closes it as any job. An opened file is listed only under its tower; the ones that are alone are listed in Share, where they can be opened or removed.
4. While alone, the panel starts with `Imported from <who>. Its tower, <name>, is not on this machine.`, or `This file does not name its tower.`, ShowInTower is absent, and Esc past the last level goes back to the tower.
5. The Settings panel closes when a file opens, so the job is not hidden behind it.
6. Tests: the tower is written, read back, cut at the limit and refused when it is not text; a file for the tower on screen, for another tower in the library (the pending file opens after the tower), for no tower here, and without a name. An e2e case: a file for another tower in the library ends in Trace on that tower.

Files: src/core/trace-file.ts, src/app/trace/openTimeline.ts+, src/app/trace/opened.ts, src/app/trace/store.ts, src/app/trace/Share.tsx, src/app/trace/Details.tsx, src/app/trace/keys.ts, src/app/hud/Settings.tsx, tests/trace-file.test.ts, tests/trace-open-timeline.test.ts+, e2e/trace.spec.ts, src/app/trace/EventDetails.tsx (optional), src/app/trace/BarControls.tsx (optional), src/app/trace/TraceSpace.tsx (optional), src/app/App.tsx (optional), e2e/trace-data.ts (optional), tests/trace-store.test.ts (optional), tests/trace-tabs.test.ts (optional)
