# 525-view 12b: pointing at the time tower

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/app/trace/{TimeTower.tsx,towerModel.ts,framing.ts,store.ts}, src/app/scene/TextBatch.tsx, src/app/hud/Tooltip.tsx.
Verify: `run typecheck`, `run test` on tests/trace-camera.test.ts and tests/trace-tower.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

1. A click on a marker or a cell opens its event, on a plate its phase, on empty space goes one step back. Hover shows a pointer and the event's title, agent and duration as a small label next to the cursor, inside the window. A drag never counts as a click.
2. With a phase open the floors above it are hidden and the next one below is dim, and the names of its model runs are shown, those that would cover another left out. The choice of names is a pure function in towerModel.ts, with a test.

Files: src/app/trace/TimeTower.tsx, src/app/trace/TowerNames.tsx+, src/app/trace/TowerTip.tsx+, src/app/trace/towerModel.ts (optional), src/app/trace/TraceSpace.tsx (optional), src/app/App.tsx (optional), src/app/trace/trace.css (optional), tests/trace-tower.test.ts (optional)
