# 530 05, part 2: opening a file goes to its tower

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; new files under 300 lines. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/app/trace/{Share,Details}.tsx, src/app/trace/{openTimeline,opened,store,scope,keys}.ts, src/app/store.ts lines 55-70 and 150-170, src/app/hud/Settings.tsx lines 1-60 and 215-230, e2e/trace.spec.ts. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on the test files named below and on every tests/trace-*.test.ts and tests/voice-trace-*.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#530): the file knows its tower; the screen must use it.

1. Share.tsx, readTimeline: after unpackJob, placeTimeline decides. `here`: close the library, openFile, go to Trace (or stay in Analysis). `tower`: hold(file), then openPath(path) of the app store; setScope opens the file. `alone`: close the library, openFile(file, true), go to Trace. Settings, the Share dialog and the drop all pass through readTimeline already.
2. Settings.tsx: the panel closes when a file opened, so the job is not hidden behind it; a problem leaves it open.
3. Details.tsx: while alone, the job's panel starts with `Imported from <who>. Its tower, <name>, is not on this machine.` (without a name of who: `Imported.`), or `This file does not name its tower.` Put the text in opened.ts as `aloneLine(entry)`.
4. Share dialog: below `Open a file`, when strayFiles is not empty, a list `Files of other towers`, each with a button that shows it (through the same placement as opening it) and a `Remove` button.
5. keys.ts, `back`: when alone and there is nothing left to undo, go back to the tower.
6. Tests: aloneLine in its three forms; `back` when alone. In e2e/trace.spec.ts, one test: a file saved from a job of another tower of the library, opened through the Share dialog, ends in Trace with that tower open. Follow the existing test that opens a saved file.

Files: src/app/trace/Share.tsx, src/app/trace/Details.tsx, src/app/trace/opened.ts, src/app/trace/keys.ts, src/app/hud/Settings.tsx, e2e/trace.spec.ts, tests/trace-open-timeline.test.ts, src/app/trace/share.css (optional), src/app/trace/openTimeline.ts (optional), e2e/trace-data.ts (optional), tests/trace-keys.test.ts (optional)
