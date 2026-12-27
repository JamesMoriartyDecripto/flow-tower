# 530 05, part 1: a timeline file knows its tower

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; new files under 300 lines. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/core/trace-file.ts lines 60-185, src/app/trace/{scope,store,opened}.ts, src/app/graph.ts line 59, tests/trace-file.test.ts lines 1-60, tests/trace-store.test.ts lines 1-60. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on the test files named below and on every tests/trace-*.test.ts and tests/voice-trace-*.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#530): a file does not say its tower, so it opens over whichever tower is on screen.

1. trace-file.ts: the job in a file has an optional `tower`, text of at most 200 characters. packJob writes it, cut at 200, and it is redacted like the rest. A file without it still opens.
2. store.ts: new state `alone: boolean` (false) and `pending?: OpenedJob`. `openFile(file, alone = false)` sets alone. `hold(file)` keeps a file as pending. setScope: when the scope changes and there is a pending file whose tower belongs to the new scope, it opens that file (openFile) and sets the space to `trace`; a pending file that does not belong is dropped. open and showOpened set alone to false, except showOpened of a file whose tower does not belong to the scope, which sets it to true.
3. scope.ts: selectGroups stays as it is; new `strayFiles(opened, scope)`: the opened files that do not belong to the scope.
4. New src/app/trace/openTimeline.ts, no React: `placeTimeline(file, { workspace, repos, scope })` returns `{ kind: 'here' }`, `{ kind: 'tower', path }` with the path from towerPath, or `{ kind: 'alone' }`. A file with no tower name is `alone`. A tower that belongs to the scope is `here`, before any search in the library.
5. Tests: the tower is written, read back, cut, and refused when it is not text; the four cases of placeTimeline; a pending file opens after the scope of its tower arrives and is dropped by another scope; alone in each case of point 2.

Files: src/core/trace-file.ts, src/app/trace/store.ts, src/app/trace/scope.ts, src/app/trace/openTimeline.ts+, tests/trace-file.test.ts, tests/trace-store.test.ts, tests/trace-open-timeline.test.ts+
