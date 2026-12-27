# 525-audit 09a: remove the metric

Rules: English only; edit only the files named below; TypeScript strict; no new comment; no lint or type suppression. Behaviour does not change.
Read src/app/trace/{view,store,towerModel}.ts, src/app/trace/TimeTower.tsx, tests/trace-{view,tower,store}.test.ts. Everything you need to know is below: do not search the repository, edit at once, and let `run typecheck` list what is left.
Verify: `run typecheck`, `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): no control and no screen reaches this code. The lead has checked every reader: remove it.

1. view.ts: delete Metric, Measure, MEASURES and CELLS; stackOf(e) keeps only its last line and its first check; nodeOf(group) and floorsOf(job) lose the other parameters. The Mark `measure` stays, Analysis uses its colour. Delete label, start and end from FloorNode, shortLabel, and events from Floor.
2. store.ts: delete `metric`, and `reset` with its type. towerModel.ts and TimeTower.tsx: delete the metric field, selector and parameter.
3. Tests: drop the assertions on what is gone and the describe "trace store: reset"; keep the others.

Files: src/app/trace/view.ts, src/app/trace/store.ts, src/app/trace/towerModel.ts, src/app/trace/TimeTower.tsx, tests/trace-view.test.ts, tests/trace-tower.test.ts, tests/trace-store.test.ts, tests/trace-camera.test.ts (optional), tests/trace-tabs.test.ts (optional), tests/trace-selectors.test.ts (optional), tests/trace-bar.test.ts (optional)
