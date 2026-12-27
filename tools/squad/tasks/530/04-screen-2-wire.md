# 530 04, part 2: the scope follows the open tower

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; new files under 300 lines. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/app/App.tsx lines 1-60 and 118-142, src/app/trace/scope.ts, src/app/trace/store.ts lines 85-160, src/app/trace/Analysis.tsx lines 85-130, src/app/trace/Details.tsx lines 125-140, src/core/loader.ts line 6, src/server/repo-name.ts, tests/repo-name.test.ts, tests/npm-name.test.ts. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on the test files named below and on every tests/trace-*.test.ts and tests/voice-trace-*.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#530): nothing sets the scope yet, so Trace is empty for every tower.

1. App.tsx: a new hook `useTraceScope`, called right after useTowerOnOpen, so its effect runs after the one that goes back to the tower. It reads the stack, the workspace and `repos` of the trace store, and calls setScope(scopeOf(workspace, stack, repos)); with no workspace it does nothing. It runs again when any of the three changes.
2. Analysis.tsx: under the heading `Overview`, one dim line with the job's tower and project, the same text as in Details.tsx: move that text to a function `jobPlace(job)` in words.ts and use it in both.
3. src/server/repo-name.ts moves to src/core/repo-name.ts, since the loader in core uses it: core never imports from server. Delete the old file with `delete_file` if you have it; else leave in it only `export { repoName } from '../core/repo-name.ts';`. Fix the import in the loader and in the test.
4. Tests: jobPlace with both, with one and with none, in tests/trace-screen.test.ts.
5. Points 1 to 4 are already in the working tree, complete: keep them. What is left is tests/npm-name.test.ts: it reads every file git tracks, and fails on one that was moved or deleted and not yet committed. Skip the files that are no longer on disk (existsSync), nothing else.

Files: tests/npm-name.test.ts, src/app/App.tsx, src/app/trace/Analysis.tsx, src/app/trace/Details.tsx, src/app/trace/words.ts, src/core/repo-name.ts+, src/core/loader.ts, src/server/repo-name.ts, tests/repo-name.test.ts, tests/trace-screen.test.ts
