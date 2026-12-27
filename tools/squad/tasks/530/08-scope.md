# 530 08: the folder name arriving late closes nothing

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; files under 300 lines. Every new test must fail without the change. Every file under Files without (optional) must change: do not finish before all points are done.
Read src/app/trace/store.ts lines 95-130 and 155-180, tests/trace-store.test.ts. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on every tests/trace-*.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#530): the folder names arrive with the list of jobs, after the first scope. A request made in the first second (by voice, or a file dropped) loses its job when they arrive.

1. setScope: when the names are the same and the current scope has no `repo` yet, it only sets the new scope: the open job, the view, a pending file and a job being loaded stay as they are. Every other change works as now.
2. Tests: a job open before the folder name arrives stays open; one being loaded still opens; a change from one folder to another, or to another tower, closes it as now.

Files: src/app/trace/store.ts, tests/trace-store.test.ts
