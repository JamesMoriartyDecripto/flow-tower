# 530 02: the server says the tower and the project

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; new files under 300 lines. Every new test must fail without the change.
Read src/server/trace-db.ts, src/server/traces.ts, src/server/plugin.ts lines 140-175, src/core/{trace,trace-job}.ts, src/core/loader.ts lines 110-125 and 199-245, tests/traces-route.test.ts, tests/trace-job.test.ts. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on the test files named below and on every tests/trace-*.test.ts and tests/voice-trace-*.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#530): the list of jobs has no tower, and the page does not know which project folder a tower comes from.

1. trace-db.ts (its version is already 2): the job list and the rows carry `tower`; a job's tower is the one of its runs, else of its events (MAX of the ones that are set). TraceJobSummary, TraceRunRow, TraceEventRow and TraceJob get `tower` (null in rows and summary, optional in TraceJob); buildJob sets it.
2. loader.ts: LoadResult gets `repos: Map<string, string>`, tower id to the folder name of its project. New src/server/repo-name.ts, `repoName(dir)`: the name of the folder, or of the main checkout when `.git` is a file that points into `<main>/.git/worktrees/<name>`, as tools/squad/ledger.mjs does.
3. traces.ts: tracesHandler(path, repos) with `repos: () => Record<string, string>`; GET / answers { jobs, repos }. It stays behind the same local-only check, so a folder's name never reaches a remote viewer. plugin.ts passes the names of the loaded library.
4. Tests: the list and the job carry the tower; rows with no tower give null; repos are in the answer; repoName on a folder, on a worktree and on a folder without git.
5. The code is already in the working tree, complete: keep it. What is left is tests/trace-db.test.ts, whose list of jobs expects no `tower`: add it to the expected rows, and make one of the sample rows name a tower so the MAX is proved.

Files: src/server/trace-db.ts, src/server/traces.ts, src/server/plugin.ts, src/server/repo-name.ts+, src/core/trace.ts, src/core/trace-job.ts, src/core/loader.ts, tests/trace-db.test.ts, tests/traces-route.test.ts, tests/trace-job.test.ts, tests/repo-name.test.ts+, e2e/trace-data.ts, tests/trace-run.test.ts (optional), tests/trace-store.test.ts (optional), tests/trace-file.test.ts (optional), tests/trace-tabs.test.ts (optional), tests/voice-trace-report.test.ts (optional), tests/voice-trace-tools.test.ts (optional)
