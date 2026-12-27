# 525-audit 12: the playhead changes colours, not the tower

Rules: English only; edit only the files named below; TypeScript strict; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines. Every new test must fail on the code as it is now.
Read src/app/trace/TimeTower.tsx, src/app/trace/towerModel.ts, src/app/trace/selectors.ts, src/app/scene/batch.ts, tests/trace-tower.test.ts, tests/trace-camera.test.ts.
Verify: `run typecheck`, `run test` on tests/trace-tower.test.ts and tests/trace-camera.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): measured in the browser, a replay of 1,000 events runs at 19 frames a second in Trace. At each event the playhead passes, towerModel, the plates, the lines, the texts and the instanced meshes are all built again, and only colours have changed.

1. towerModel.ts: TowerView loses `passed`. Each TowerInstance gets `litFrom`: the place, in start order from 0, of the first of its events that is in the pick and the search. Its `colour` is the lit one, or the dim one when no event of it is in the pick and the search or its floor is below the open phase. A pure exported function `colourAt(item, passed)` gives `item.colour` when `item.litFrom < passed`, and the dim colour otherwise. The result on screen is the same as now for every playhead.
2. passedCount reads a list of the start positions on the axis, in order, that is kept for the job (use the memo helper of selectors.ts, exported from there), and finds the count by binary search.
3. TimeTower.tsx: the model does not depend on the playhead. Marks gets `passed` as a prop: the mesh and its matrices are built from geometry, items and scale only; an effect on mesh and `passed` writes the colours with setColorAt, sets `instanceColor.needsUpdate` and calls invalidate. Colours are resolved once for each theme colour in a cache that lives with the mesh. Plates and Structure take the model as now.
4. Tests: change the ones that passed `passed` to towerModel so they ask colourAt instead; new ones for litFrom on a node of several events, for an event out of the pick, and for passedCount at 0, between two starts, at two equal starts, and at 1.

Files: src/app/trace/towerModel.ts, src/app/trace/TimeTower.tsx, src/app/trace/selectors.ts, tests/trace-tower.test.ts, tests/trace-camera.test.ts (optional), tests/trace-replay.test.ts (optional), tests/trace-selectors.test.ts (optional)
