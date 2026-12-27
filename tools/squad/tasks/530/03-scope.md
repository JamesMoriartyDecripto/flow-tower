# 530 03: which jobs belong to a tower

Rules: English only; edit only the files named below; TypeScript strict in src and tests; no comment but the kinds the style rules keep; no lint or type suppression; plain functions; new files under 300 lines. Every new test must fail without the change.
Read src/app/trace/store.ts, src/app/trace/opened.ts, src/app/graph.ts (towerPath), src/core/types.ts lines 105-142, tests/trace-store.test.ts lines 1-60. All you need is here and in those files: do not search further.
Verify: `run typecheck`, `run test` on the test files named below and on every tests/trace-*.test.ts and tests/voice-trace-*.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#530): one pure rule must decide what belongs to the open tower, for the list, the newest job, the files and the voice.

1. New src/app/trace/scope.ts, pure. `interface Scope { names: string[]; repo?: string }`: the names of the tower on screen and of the towers it is nested in, and the folder name of its project. `scopeOf(ws, stack, repos)`. `belongs(scope, tower)`: the name equals one of the names, case and outer spaces ignored; a missing tower never belongs.
2. `jobsFor(jobs, scope)`: `{ own, others, unnamed }`. own = belongs and (scope.repo is unknown or equals job.project); others = belongs, from another project; unnamed = how many jobs name no tower. The order of the list is kept.
3. `towerFor(ws, repos, { tower, project })`: the id of the tower a timeline file belongs to: same name, in the project of the same folder name first, else the first by library order; undefined when there is none.
4. store.ts: state gets `scope?: Scope`, `repos` (from refresh()), and `setScope(scope)`. When the names or the repo change, the open job closes with its view (viewDefaults) and any open request is dropped. goTo opens the newest of `own`, never of `others`. `open(key)` stays.
5. Tests in tests/trace-scope.test.ts and the store test: a nested tower sees its parent's jobs; another project's jobs with the same tower name are in `others`; no tower, no match; two towers of one name choose by project; a change of scope closes the job and drops a slow answer; the same scope again changes nothing; goTo with only `others` opens nothing.

Files: src/app/trace/scope.ts+, src/app/trace/store.ts, tests/trace-scope.test.ts+, tests/trace-store.test.ts, tests/trace-tabs.test.ts (optional)
