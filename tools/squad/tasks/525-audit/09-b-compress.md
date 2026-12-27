# 525-audit 09b: pauses are always compressed

Rules: English only; edit only the files named below; TypeScript strict; no new comment; no lint or type suppression. Behaviour does not change.
Read src/app/trace/{time,selectors,store,keys,towerModel}.ts, src/app/trace/{TimeBar,Lanes,BarControls,TimeTower,Analysis,Details}.tsx, tests/trace-{time,bar,tower,store,selectors}.test.ts. Everything you need to know is below: do not search the repository, edit at once, and let `run typecheck` list what is left.
Verify: `run typecheck`, `run test` on the test files named below; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): no control and no screen reaches this code. The lead has checked every reader: remove it.

1. New signatures: axis(events), buildSpans(events), axisOf(job), shownEvents(job, range, hidden), passedCount(job, head). Delete `compress` from the store, from TowerView and from every caller. Delete `width` from the TimeAxis type and its returned objects (the local variable stays, without the `|| 1`, because a zero length returns before).
2. Tests that called axis(events, false) used it for a plain scale: call axis(events), and where a pause is longer than 10 minutes shorten it so the expected numbers stay the same.

Files: src/app/trace/time.ts, src/app/trace/selectors.ts, src/app/trace/store.ts, src/app/trace/keys.ts, src/app/trace/towerModel.ts, src/app/trace/TimeBar.tsx, src/app/trace/Lanes.tsx, src/app/trace/BarControls.tsx, src/app/trace/TimeTower.tsx, src/app/trace/Analysis.tsx, src/app/trace/Details.tsx, tests/trace-time.test.ts (optional), tests/trace-bar.test.ts (optional), tests/trace-tower.test.ts (optional), tests/trace-store.test.ts (optional), tests/trace-selectors.test.ts (optional), tests/trace-camera.test.ts (optional), tests/trace-tabs.test.ts (optional), tests/trace-charts.test.ts (optional), tests/trace-drag.test.ts (optional), tests/trace-view.test.ts (optional), tests/trace-replay.test.ts (optional), tests/trace-cost.test.ts (optional), tests/trace-stats.test.ts (optional), tests/trace-work.test.ts (optional)
