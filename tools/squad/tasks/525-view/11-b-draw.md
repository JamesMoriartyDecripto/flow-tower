# 525-view 11b: the time tower, drawn

Rules: English only; edit only the files named below; TypeScript strict, plain functions and React function components; no comment but the kinds the style rules keep; no lint or type suppression; every file under 300 lines; colours only through the CSS variables of src/app/styles.css or the TONE map of src/app/trace/tones.ts.
Read src/app/App.tsx (the Canvas), src/app/scene/{batch.ts,BatchLine.tsx,TextBatch.tsx,frameBudget.ts}, how src/app/scene/Layer.tsx passes a font to TextBatch, src/app/trace/{towerModel,store,selectors}.ts.
Verify: `run typecheck`, `run test` on tests/trace-tower.test.ts; `finish` with the output and a `Known gaps:` line. steps.sh runs the full check after finish.
Skills: tests

Why (#525): never one mesh per event: a job has hundreds, and per-node meshes dropped the app to 14 FPS.

1. New src/app/trace/TimeTower.tsx: instanced meshes for the three markers (hexagon a model run, cube a script, sphere a person) and for the cells, one BatchLine for plates, edges and the path between floors, one TextBatch for floor titles, readable from the front. Ambient and directional light, and Environment only if it needs nothing from the tower. Rendering stays on demand.
2. App.tsx renders it in the Canvas in the trace space, nothing in the analysis space.

Files: src/app/trace/TimeTower.tsx+, src/app/App.tsx
