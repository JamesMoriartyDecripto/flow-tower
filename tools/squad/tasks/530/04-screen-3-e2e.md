# 530 04, part 3: the browser cases

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; new files under 300 lines. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read e2e/trace-data.ts, e2e/trace.spec.ts lines 1-80, examples/team-hub/team-hub.tower.yaml lines 1-15 (its `name`), src/app/trace/EmptyTrace.tsx, src/app/trace/words.ts. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on the test files named below and on every tests/trace-*.test.ts and tests/voice-trace-*.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#530): the browser tests use a job that names no tower, which Trace no longer shows.

1. e2e/trace-data.ts: the invented runs, events and job summaries name the tower that PAGE opens in e2e/trace.spec.ts (the `name` of team-hub's file). mockTraces answers `repos: {}` with the jobs, so the job is this project's. It takes an optional `tower` to record the job under another name, and an optional `repos`.
2. e2e/trace.spec.ts, three new tests: a job of a tower that is not on screen gives the empty panel with the tower's name and no time bar; a job of the same tower in another project (repos names the open tower's id with another folder) gives the panel with a button that opens the job; with a job open, opening another tower from the store (`window.__flowTower.store.getState().openPath([id])`) and going to Trace shows the empty panel.
3. You cannot run Playwright: run the typecheck, and read your selectors against the components.

Files: e2e/trace-data.ts, e2e/trace.spec.ts
