# 530 04: the screen follows the open tower

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; new files under 300 lines. Every new test must fail without the change.
Read src/app/trace/{Spaces,TraceSpace,BarControls,Details,EventDetails,scope,store,words}.tsx or .ts, src/app/App.tsx lines 40-80 and 130-145, src/app/trace/Analysis.tsx lines 195-230. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on the test files named below and on every tests/trace-*.test.ts and tests/voice-trace-*.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#530): the tabs, the job list and the panels show the jobs of any tower.

1. App.tsx: the effect that follows the tower stack also calls setScope(scopeOf(...)), before anything can open a job; it runs again when `repos` arrive.
2. The tabs stay as they are when any job is recorded or opened. In Trace and Analysis with no job of this tower: a panel with the title `Nothing recorded for <tower name> yet`, one line `Jobs appear here when the system this tower describes records them under this tower's name.`, and, when it is not zero, `<n> recorded jobs name no tower.` No figure, no bar and no 3D tower of another job behind it.
3. BarControls job select: the jobs of `own`, then an optgroup `Other projects` for `others`, then `Imported` for the opened files that belong to this tower. The select shows when there is anything to choose.
4. The heading of the details and of Analysis names the tower and the project of the job. ShowInTower renders only when the tower on screen has that node.
5. Tests: in tests/trace-tabs.test.ts or a new tests/trace-screen.test.ts, on the pure parts (the groups of the select as data, the empty text). Add to e2e/trace.spec.ts: with a job of a tower that is not on screen, Trace shows the empty panel and no event; with a job of the tower on screen it opens; opening another tower and coming back shows no old job. The mock job in e2e/trace-data.ts carries the name of the tower the spec opens.

Files: src/app/App.tsx, src/app/trace/Spaces.tsx, src/app/trace/TraceSpace.tsx, src/app/trace/BarControls.tsx, src/app/trace/Details.tsx, src/app/trace/EventDetails.tsx, src/app/trace/Analysis.tsx, src/app/trace/EmptyTrace.tsx+, src/app/trace/words.ts, src/app/trace/scope.ts (optional), src/app/trace/trace.css (optional), e2e/trace.spec.ts, e2e/trace-data.ts, tests/trace-screen.test.ts+, tests/trace-tabs.test.ts (optional)
